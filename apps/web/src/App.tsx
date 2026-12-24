import { ChatDestination } from './chat/ChatDestination';
import { ChatOrgSettingsPanel, ChatPreferences } from './chat/ChatSettingsPanels';
import { createChatClient, parseChatLink } from './chat/chatClient';
import { WorkspaceFilePicker, type WorkspaceFileRequest } from './ask/WorkspaceFilePicker';
import { currentShortcutKey, invokeWorkspaceShortcut, useAccountWorkspaceShortcuts, useTemporaryOverlay, useWorkspaceShortcut, fixedShortcuts, workspaceShortcutKeys, workspaceShortcutLabel, workspaceShortcuts, type WorkspaceShortcut } from '@cwos/ui';
import {
  ConversationThread,
  ConversationTurn,
  WorkspaceConversation,
  type ConversationEvidenceItem
} from './WorkspaceConversation';
import { populateDevDemoData } from './devDemoSeeder';
import { ConsolidatedNotice, Notifications } from './Notifications';
import { useOnboarding } from './useOnboarding';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InvitationLookupResponse, PostAuthBootstrapResponse, TermsDocument } from '@cwos/api-contracts';
import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';
import {
  AuthEntryIntent,
  DirectRequest,
  detectDeferredAiCapability,
  readDirectRequest,
  AuthEntryMethod,
  CompanyContactSummary,
  DEFAULT_LIBRARY_VIEW_PREFERENCES,
  DEFAULT_NOTES_VIEW_PREFERENCES,
  DEFAULT_PROJECT_DOCUMENTS_PREFERENCES,
  LibraryConnectionSummary,
  LibraryEntry,
  LibraryViewPreferences,
  NotesViewPreferences,
  OrganisationLifecycle,
  OrganisationRole,
  OverviewDocumentPreviewItem,
  PersonContactSummary,
  ProjectContactItem,
  ProjectDocumentEntry,
  ProjectDocumentsViewPreferences,
  DEFAULT_SCHEDULE_VIEW_PREFERENCES,
  BoardSummaryItem,
  BoardTemplateDefinition,
  VisualBoardMeta,
  VisualBoardWorkspacePayload,
  ReminderOccurrenceView,
  ScheduleItemSummary,
  ScheduleViewPreferences,
  computeProjectWorkSpaceDashboardSummary,
  evaluateOwnerExpiryReminder,
  extractProjectIdFromDeepLink,
  sanitizeProtectedDeepLinkPath
} from '@cwos/domain';
import {
  AdaptiveHome,
  AICompanionMode,
  AppearanceSwitcher,
  AskSearchComposer,
  AppearanceMode,
  AuthEntryView,
  TermsAcceptanceView,
  GuideCard,
  GuidePreferencesPanel,
  HomeGuideSlot,
  PAGE_TIPS,
  PageTip,
  guideStepsFor,
  FloatingAISearch,
  HomeLayoutOption,
  PersistentAICompanionFloating,
  PersistentAICompanionPanel,
  SplitLauncherHome,
  BillingStatusViewModel,
  BrandedBootstrapLoader,
  Button,
  CompanyDetailsData,
  ConfirmDialog,
  ContactsWorkspace,
  ContextualState,
  CreateOrganisationView,
  Dialog,
  EmailVerificationView,
  GlobalHeader,
  HierarchyNode,
  HomeHub,
  ImageAssetPicker,
  InvitationAcceptanceView,
  LibraryView,
  LoadingRows,
  ComposerAttachmentsContext,
  LayoutContext,
  type LayoutStore,
  AddToBoardDialog,
  type BoardRecord,
  type DuplicateFlag,
  type MergeSide,
  type RecordReference,
  type ReminderActions,
  type ReminderDraft,
  ReminderEditor,
  formatDate,
  localDateTime,
  type SchedulePeople,
  type ComposerAttachments,
  type ComposerFile,
  type ListLoadState,
  MemberDetailsViewModel,
  MyWorkSection,
  NonHomeShell,
  OrgGeneralSettingsData,
  OrgManagedConnectionItem,
  StorageConnectionsPanel,
  ProjectLocationFields,
  DEFAULT_PROJECT_LOCATION,
  effectiveProjectFolder,
  type ProjectLocationValue,
  type StorageOverviewData,
  OrgSettingsGeneralPanel,
  OwnerExpiryReminderModal,
  ProfileNotificationPreferencesPanel,
  ProjectDashboardPayload,
  ProjectDashboardView,
  OrgStageConfigItem,
  OverviewAttachmentDefaultDestination,
  OverviewLinkableFileOption,
  OverviewNoteAttachmentItem,
  OverviewNoteCategoryItem,
  OverviewNoteItem,
  OverviewStorageDestinationOption,
  OverviewUntitledDraft,
  PasswordRecoveryView,
  PeopleWorkspace,
  PersonDetailsData,
  PreHomePendingInviteItem,
  PreHomeShell,
  ProjectContactsWorkspace,
  ProjectDestination,
  ProjectDocumentsBrowserView,
  ProjectDocumentsConnectionItem,
  ProjectLifecycleState,
  ProjectOverviewView,
  ProjectShell,
  ProjectTeamViewData,
  ProjectTeamWorkspace,
  ProjectsBrowserView,
  QuickAccessPinItem,
  SaveSyncStatus,
  StructuredFormWrapper,
  Tabs,
  TextField,
  WorkSpaceApprovedStage,
  WorkSpaceConflictPrompt,
  WorkSpaceConnectionSummary,
  WorkSpaceDashboardSummaryView,
  WorkSpaceEntryItem,
  WorkSpaceFilterState,
  WorkSpaceView,
  WorkSpaceViewPreferences,
  ScheduleWorkspace,
  MeetingsWorkspace,
  VisualBoardStudio,
  VisualBoardsHome,
  type BoardDetailsPayload,
  type MeetingWorkspaceData,
  applyAppearanceTheme
} from '@cwos/ui';
import { ApiClientError, EstablishSessionApiResponse, webApiClient } from './api/client';
import { TasksDestination } from './tasks/TasksDestination';
import { createTaskLocalStore } from './tasks/taskLocalStore';
import {
  BrowserConflictRecord,
  BrowserDraftRecord,
  BrowserPersistenceDiagnostics,
  BrowserQuarantineRecord,
  applyBrowserBootstrapSnapshot,
  applyBrowserSyncPushResults,
  claimBrowserPendingOps,
  clearBrowserOfflineDataOnSignOut,
  clearLocalUntitledNoteDraft,
  discardBrowserQuarantinedOp,
  getBrowserDeviceId,
  listBrowserDrafts,
  loadLocalUntitledNoteDraft,
  markBrowserConflictResolved,
  probeBrowserPersistenceDiagnostics,
  releaseBrowserClaimedOps,
  retryBrowserQuarantinedOpIfPermitted,
  saveBrowserDraftAndEnqueueOp,
  saveLocalUntitledNoteDraft,
  saveLocalWorkSpaceMetadataDraftAndQueueSync,
  setBrowserOfflineScope
} from './offline/indexedDbStore';
import { AccountSecurity } from './account/AccountSecurity';
import { BillingSettings } from './account/BillingSettings';
import { ExportDialog, type ExportTarget } from './account/ExportDialog';
import { OrganisationManagement, OwnershipRequests, PendingDeletion } from './account/OrganisationManagement';
import { METHOD_NAMES, ReauthenticationProvider, type PendingProof, type SignInMethod } from './account/Reauthentication';
import { useScheduleActions } from './schedule/useScheduleActions';
import { useSavedConversations } from './ask/useSavedConversations';
import { Alert, App as AntApp, Select, Input } from 'antd';

type PreHomeStage =
  | 'loading'
  | 'entry'
  | 'forgot_password'
  | 'reset_password'
  | 'identity_collision'
  | 'terms_required'
  | 'verification_required'
  | 'no_active_org'
  | 'invitation'
  | 'org_pending_deletion_recovery'
  | 'org_pending_deletion_blocked'
  | 'deep_link_unavailable'
  | 'workspace';

type WorkspaceRoute =
  | { view: 'home' }
  | { view: 'my_work'; section: MyWorkSection }
  | { view: 'projects_browser' }
  | { view: 'chat'; conversationId?: string; messageId?: string | null }
  | { view: 'project'; origin?: 'my_work' | 'projects'; projectId: string; destination: ProjectDestination; dashboardOpen: boolean }
  | { view: 'library' }
  | { view: 'people' }
  | { view: 'contacts' }
  | { view: 'org_settings'; tab: 'general' | 'connections' | 'billing' | 'management' }
  | { view: 'profile'; tab: 'info' | 'security' | 'preferences' }
  | { view: 'notifications' }
  | { view: 'help' };

interface LocalProject {
  personallyInvolved?: boolean;
  id: string;
  name: string;
  sectionId?: string | null;
  subsectionId?: string | null;
  thumbnailUrl?: string | null;
  lifecycle?: ProjectLifecycleState;
  trashedAt?: string | null;
  scheduledPurgeAt?: string | null;
  aboutContent?: string;
  aboutRevision?: number;
  hierarchyRevision?: number;
  rowRevision?: number;
  effectiveAccess?: 'view' | 'edit' | 'full';
  syncState?: string;
}

interface HierarchySectionItem {
  id: string;
  name: string;
  sortOrder: number;
  rowRevision: number;
}

interface HierarchySubsectionItem {
  id: string;
  sectionId: string;
  name: string;
  sortOrder: number;
  rowRevision: number;
}

interface OfflineSessionHint {
  accountId: string;
  orgId: string;
  orgName: string;
  orgLogoUrl?: string | null;
  membershipId: string;
  role: OrganisationRole;
  isPrimaryOwner: boolean;
  orgLifecycle: OrganisationLifecycle;
  activationGeneration: number;
  canonicalEmail: string;
  displayName: string;
  providerIdentity?: string | null;
  leaseExpiresAt: string;
}

const OFFLINE_SESSION_HINT_KEY = 'cwos_offline_session_hint_v1';

function saveOfflineSessionHint(hint: OfflineSessionHint): void {
  try {
    sessionStorage.setItem(OFFLINE_SESSION_HINT_KEY, JSON.stringify(hint));
  } catch {
    // Storage quota unavailable
  }
}

function loadOfflineSessionHint(): OfflineSessionHint | null {
  try {
    const raw = sessionStorage.getItem(OFFLINE_SESSION_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSessionHint;
    if (!parsed.accountId || !parsed.orgId || !(Date.parse(parsed.leaseExpiresAt) > Date.now())) {
      sessionStorage.removeItem(OFFLINE_SESSION_HINT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function clearOfflineSessionHint(): void {
  try {
    sessionStorage.removeItem(OFFLINE_SESSION_HINT_KEY);
  } catch {
    // Ignore storage error
  }
}

const PKCE_STORAGE_KEY = 'cwos_pending_pkce_v1';

interface HelpTopic {
  id: string;
  category: string;
  title: string;
  summary: string;
  roles?: OrganisationRole[];
  targetRoute?: WorkspaceRoute;
  targetLabel?: string;
}

const HELP_GUIDE_TOPICS: HelpTopic[] = [
  {
    id: 'profile_theme',
    category: 'Profile & Preferences',
    title: 'Use the Profile menu',
    summary: 'Click your name or picture at the top right to open My Profile, Settings, Theme, Help & Guide and Sign Out. On narrow screens only your picture or initials show. Use the arrow keys to move through the menu. Click elsewhere or press Escape to close it.'
  },
  {
    id: 'terms_once',
    category: 'Profile & Preferences',
    title: 'Accept the Terms and Conditions',
    summary: 'You are asked once, after you sign in for the first time, or in the sign up form if you use email. Your workspace opens after you accept. Decline and sign out leaves your account signed out, and you are asked again next time. You are asked again only when a new version is published.'
  },
  {
    id: 'first_guide',
    category: 'Quick Start (Optional)',
    title: 'Use, stop or restart the guide',
    summary: 'After your first sign in, Home offers a guide of five short steps. You can keep working while it is open. Close it with the cross or Escape and continue later from Home, or choose Skip. To see it again, choose Restart the guide on this page, or Restart guide in My Profile, Preferences.'
  },
  {
    id: 'page_tips',
    category: 'Quick Start (Optional)',
    title: 'Tips on each page',
    summary: 'A short tip appears the first time you open each main page. Close it with the cross. To stop the guide and all tips, turn off Show guide and tips in My Profile, Preferences.'
  },
  {
    id: 'theme_appearance',
    category: 'Profile & Preferences',
    title: 'Change Theme: Light, Dark or System',
    summary: 'Open the Profile menu and choose Light, Dark or System beside Theme. The change applies at once and the menu stays open. System follows your device. Your choice is remembered on this device for your account and does not change your other devices.'
  },
  {
    id: 'inline_studio_stages',
    category: 'Projects & Work Space',
    title: 'Add a Stage from Work Space',
    summary: 'Open the Stage control on a Work Space file and choose Add Stage. Type a name and press Enter. Press Escape or Cancel to go back without adding it. The new Stage is available across every Project in your Organisation. Names must be unique.'
  },
  {
    id: 'configure_stages',
    category: 'Projects & Work Space',
    title: 'Rename, reorder or deactivate Stages',
    summary: 'Open the Stage control on a Work Space file and choose Configure Stages. Drag a Stage, or use its up and down arrows, to reorder. Choose the pencil to rename: files that use the Stage show the new name. Deactivate stops offering a Stage, and files that already use it keep it. Choose Save to apply reordering and deactivation.'
  },
  {
    id: 'stage_permissions',
    category: 'Projects & Work Space',
    title: 'Who can change Stages',
    summary: 'Organisation Owners and Admins can add and configure Stages while online in an active workspace. Choosing a Stage for a file is separate and needs Edit or Full Access to the Project. If you can open the Stage list but do not see Add Stage, you can assign Stages but not configure them.'
  },
  {
    id: 'ai_use',
    category: 'Search & AI',
    title: 'See how much AI your studio used',
    summary: 'Open Organisation Settings, Subscription & Billing. AI & Search shows how many questions AI answered this month for everyone in your Organisation. Trying the same question again counts once. Searches and failed requests are not counted.',
    roles: ['owner', 'admin']
  },
  {
    id: 'ask_search_suggestions',
    category: 'Search & AI',
    title: 'Search suggestions',
    summary: 'While the search bar is empty it shows examples of what you can find, such as drawings, tasks, meetings and notes. They pause as soon as you click into it. Search looks for your words in names, notes and agendas, so type part of a file name or title.'
  },
  {
    id: 'search_processing',
    category: 'Search & AI',
    title: 'Wait for, cancel or repeat a search',
    summary: 'A short message shows whether the app is searching or preparing a response. Choose Cancel to stop waiting. If a search is stopped or fails, choose Search again or Try again.'
  },
  {
    id: 'loading_sync_indicators',
    category: 'Offline & Sync',
    title: 'Loading, offline and saving messages',
    summary: 'Grey placeholder rows mean a list is still loading, not empty. If a list cannot load you will see Try again where it is available. Offline appears at the top when there is no connection. Work marked as saved locally or pending has not reached the server yet, and syncs after you reconnect.'
  },
  {
    id: 'responsive_navigation',
    category: 'Navigation',
    title: 'Use a small window, tablet or phone',
    summary: 'On narrow screens the main navigation moves below the header and scrolls sideways. Choose Menu to open My Projects, Boards, Tasks, Schedule and Meetings. Tap outside the drawer or press Escape to close it. Wide tables and Boards scroll inside their own area.'
  },
  {
    id: 'sidebar_collapse',
    category: 'Navigation',
    title: 'Collapse the sidebar',
    summary: 'Use the panel button on the sidebar to hide it and the button that remains to bring it back. Your choice is remembered on this device.'
  },
  {
    id: 'dismiss_menus',
    category: 'Navigation',
    title: 'Close menus and find right-click actions',
    summary: 'Click outside a menu or press Escape to close it. Unsaved Stage changes stay open until you choose Save or Cancel. Right-click a Task, file, folder or Project for its actions, or focus it and press Shift+F10. On touch devices use the visible actions button.'
  },
  {
    id: 'platform_differences',
    category: 'Navigation',
    title: 'Desktop app and web differences',
    summary:
      'Opening, renaming and moving files on your computer or NAS needs the Desktop app, and so does choosing Project or Library files for AI & Search. The web app shows the same Projects, Stages, Tasks, Chat and notes. Shortcuts use Alt on Windows and Option on a Mac (Ctrl or Cmd for copy, paste and search). In the Desktop app, Alt+Left and Alt+Right (Cmd+[ and Cmd+] on a Mac) go back and forward; browsers already do this. On phones and tablets, tap Menu for the workspace sidebar, press and hold a message or row for its actions, and use the move handles to rearrange panels.'
  },
  {
    id: 'task_context_actions',
    category: 'Keyboard Shortcuts',
    title: 'Open a Task or find its right-click menu',
    summary:
      'Click a Task row to open it, or focus the row and press Enter. To find Delete Task when you have permission, right-click the row or focus it and press Shift+F10. Use the arrow keys to move through menu actions and Enter to choose one. Click elsewhere or press Escape to dismiss the menu. Deleting a Task requires confirmation.'
  },
  {
    id: 'home_navigation',
    category: 'Navigation',
    title: 'Home and moving between areas',
    summary:
      'Home is your starting page: a greeting, AI & Search, and buttons for My Work, Projects, Library, People and Contacts, plus Organisation Settings for Admins and Owners. Choose one to open it. Inside the workspace, the top bar and the My Work sidebar (My Projects, Boards, Tasks, Schedule, Meetings, Chat and Pin) take you anywhere else.'
  },
  {
    id: 'return_home',
    category: 'Navigation',
    title: 'Return to Home',
    summary:
      'Choose Home in the top bar or your Organisation\'s name and logo at the top left, or press Alt+Shift+1 (Option+Shift+1 on a Mac) from any screen.'
  },
  {
    id: 'local_times',
    category: 'Navigation',
    title: 'Times and dates',
    summary:
      'Schedule, Meetings, Tasks and Notifications show times in the time zone of your device. If a Reminder was set in another time zone, that zone is shown in brackets.'
  },
  {
    id: 'add_section',
    category: 'Projects & Work Space',
    title: 'Group Projects in Sections',
    summary: 'On Projects, open the page actions menu beside New Project and choose Add Section. Then drag a Project onto the Section, or right-click it and choose Move. Only people who can manage Sections see this menu.',
    roles: ['owner', 'admin']
  },
  {
    id: 'archive_project',
    category: 'Projects & Work Space',
    title: 'Archive a Project and bring it back',
    summary:
      'Archive makes a Project read-only for everyone and moves it to Archived. Choose Undo in the message that follows, or open Projects, Archived and restore it later. Files in your storage are not changed.'
  },
  {
    id: 'work_space_columns',
    category: 'Projects & Work Space',
    title: 'Move or resize Work Space columns',
    summary:
      'Point at a column heading, or focus it with the Tab key, to show the controls that move and resize the column. The change is only for you.'
  },
  {
    id: 'close_new_task',
    category: 'Navigation',
    title: 'Close New Task without saving',
    summary: 'Press Escape to close New Task. If you have typed something, you are asked before it is discarded.'
  },
  {
    id: 'fixed_files_area',
    category: 'Projects & Work Space',
    title: 'The Files area stays in place',
    summary:
      "Work Space is each Project's Files area. It is always the first Project section and cannot be moved or hidden by customising the layout, so your files are always in the same place. You can still create, rename, move and organise files and folders in it as usual. Press Alt+Shift+W in a Project to go straight to it."
  },
  {
    id: 'shortcut_customisation',
    category: 'Keyboard Shortcuts',
    title: 'See, search and change shortcuts',
    summary:
      'Press ? (outside a text field) or Alt+Shift+G to open the shortcut list in My Profile, Preferences. Search it, choose a different key for a shortcut, or choose Disabled to turn it off. A key another command already uses shows that command\'s name and cannot be chosen, so two shortcuts never clash. Reset shortcuts to defaults restores the original keys. Shortcuts never fire while you type in a text field. Buttons and menus show their shortcut in their tooltip or beside the action.'
  },
  {
    id: 'chat_basics',
    category: 'Chat',
    title: 'Send messages in Chat',
    summary:
      'Open Chat from the workspace sidebar, below Meetings, or press Alt+Shift+0 from any screen. Choose New to message one person, start a group, or open the conversation for a Project or Team you belong to. Press Enter to send and Shift+Enter for a new line. The count beside Chat shows messages you have not read. Chat is not shown on Home.',
    targetRoute: { view: 'chat' },
    targetLabel: 'Open Chat'
  },
  {
    id: 'chat_message_actions',
    category: 'Chat',
    title: 'Reply, edit, delete or link a message',
    summary:
      'Right-click a message, or focus it and press Shift+F10, to reply, react, pin, copy a link, create a Task or delete it. You can edit your own messages for 24 hours. In an empty message box, press the Up arrow to edit your last message. A copied link opens the message only for people who can see that conversation.'
  },
  {
    id: 'chat_offline',
    category: 'Chat',
    title: 'Messages sent without a connection',
    summary:
      'A message written while you are offline shows as waiting. Waiting messages stay on this device, even after a reload, and are sent in order once you reconnect. A message shows as sent only after the server accepts it. If you lose access to the conversation first, the message is marked Not sent.'
  },
  {
    id: 'chat_privacy_sharing',
    category: 'Chat',
    title: 'Who can see Chat and shared items',
    summary:
      'Only people in a conversation can read it. Project and Team conversations follow current Project access and Team membership, so someone who loses access stops seeing new messages. When you share a Project, Task or file, people without access to it see only that an item is unavailable, not its name.'
  },
  {
    id: 'chat_files',
    category: 'Chat',
    title: 'Send files in Chat',
    summary:
      'Choose Add attachment, then Upload a file or Share from Creative Work OS. Uploads are off until an Organisation Admin or Owner turns on Allow file uploads in Chat in Organisation Settings. Unsupported file types are listed before you send, and you can remove them.'
  },
  {
    id: 'chat_notifications',
    category: 'Chat',
    title: 'Chat notifications and read receipts',
    summary:
      'In My Profile → Preferences, choose whether Chat notifies you about all messages, mentions only or nothing, and whether others can see when you have read their messages. Notifications never include message text. To silence one conversation, right-click it in the list and choose Mute; you can also pin or archive it there.'
  },
  {
    id: 'chat_conversation_types',
    category: 'Chat',
    title: 'Direct, group, Project and Team conversations',
    summary:
      'Direct messages are between two people. Groups are for anyone you add, and only their members can read them. A Project conversation includes everyone with access to that Project, and a Team conversation includes the Team\'s current members. Being in a conversation never gives you access to a Project.'
  },
  {
    id: 'chat_settings_admin',
    category: 'Chat',
    title: 'Chat settings for your Organisation',
    summary:
      'In Organisation Settings, Admins and Owners choose whether Chat accepts file uploads and how long messages are kept. Other Members cannot change these settings.',
    roles: ['owner', 'admin']
  },
  {
    id: 'drag_and_drop',
    category: 'Drag and Drop',
    title: 'Move items by dragging',
    summary:
      'Drag Projects, Tasks, Schedule items and files onto a valid destination. Select several items first to move them together; the preview shows how many. Places that cannot accept the items are marked, and lists scroll when you drag near their edge. Press Escape to cancel a drag. To copy a file into another folder instead of moving it, hold Ctrl or Alt as you drop. Moving files to another folder asks you to confirm first.'
  },
  {
    id: 'personal_order',
    category: 'Drag and Drop',
    title: 'Arrange Notes and Boards in your own order',
    summary:
      'In a Project\'s Notes list, open View and choose My order, then drag a Note by its handle, or focus the handle and use the arrow keys. New Notes appear at the top until you move them. In Boards, drag your own Boards the same way. Your order is personal, follows you to other devices and does not change anyone else\'s view. Boards shared with you keep their owner\'s order.'
  },
  {
    id: 'drop_files',
    category: 'Drag and Drop',
    title: 'Drop files from your computer',
    summary:
      'Drop files from your computer onto an open Chat conversation or onto AI & Search. Only the files you drop are used. If they cannot be accepted, nothing is sent and a message explains why.'
  },
  {
    id: 'customise_layout',
    category: 'Projects & Work Space',
    title: 'Customise a Project layout',
    summary:
      'In a Project, its Dashboard or Overview, choose Customise layout. Drag a panel by its handle, or focus the handle and use the arrow keys, to change its place; panels sit side by side when their widths allow. Drag the handle on a panel\'s right edge to make it a third, half, two thirds or full width, and the handle on its bottom edge to set its height; with the keyboard, focus a resize handle and use the arrow keys, or Home to fit the content again. Collapse panels you use less, hide optional ones, and choose Reset layout to go back to the default. Your layout follows your account to your other devices and does not change anyone else\'s. On narrow screens panels stack at full width.'
  },
  {
    id: 'resize_sidebar',
    category: 'Profile & Preferences',
    title: 'Resize the sidebar',
    summary:
      'Drag the edge of the My Work sidebar to make it wider or narrower, or focus the edge and use the Left and Right arrow keys.'
  },
  {
    id: 'ai_attachments',
    category: 'Search & AI',
    title: 'Attach files to AI & Search',
    summary:
      'Choose the paperclip in AI & Search, on Home, in a Project or in a conversation. Attach File and Attach Image add files from your device; in the Desktop app, Select from Project Files and Select from Library add files already in Creative Work OS that you may open. You can also drop files on the search bar or paste a screenshot. Each file shows its type, size and whether it is ready; remove any you do not want before sending. Types and sizes the AI service cannot take are listed with the reason and are not sent. Attached files are used only for that question and are not saved, and the bar names the AI provider that will receive them.'
  },
  ...fixedShortcuts.map((shortcut, index): HelpTopic => ({
    id: `fixed_shortcut_${index}`,
    category: 'Keyboard Shortcuts',
    title: shortcut.label,
    summary: `Windows and Linux: ${shortcut.windows}. Mac: ${shortcut.mac}. Works in ${shortcut.scope}.`
  })),
  {
    id: 'quick_start_owner',
    category: 'Quick Start (Optional)',
    title: 'Studio Admin / Owner Setup Overview',
    summary:
      'Create Projects in Projects -> New Project, invite Members in People -> Manage Members, and configure Organisation policies in Organisation Settings.',
    roles: ['admin', 'owner'],
    targetRoute: { view: 'org_settings', tab: 'general' },
    targetLabel: 'Open Organisation Settings'
  },
  {
    id: 'quick_start_member',
    category: 'Quick Start (Optional)',
    title: 'Getting Oriented in Your Workspace',
    summary:
      'Use My Work to track Projects you are involved in, Boards, Tasks, Schedule, Meetings, and pinned shortcuts in the sidebar. Completing guides is always optional.',
    targetRoute: { view: 'my_work', section: 'my_projects' },
    targetLabel: 'Open My Work'
  },
  {
    id: 'projects_workspace',
    category: 'Projects & Work Space',
    title: 'Creating Projects and Managing Views',
    summary:
      'Projects require only a Project Name to create under Home -> Projects. Entering a Project opens Work Space first unless a direct deep link targets another view.',
    targetRoute: { view: 'projects_browser' },
    targetLabel: 'Open Projects'
  },
  {
    id: 'tasks_schedule_reminders',
    category: 'Tasks, Schedule & Reminders',
    title: 'Personal Schedule, Meetings, and Reminders',
    summary:
      'Schedule holds Calendar and personal Reminders tabs inside Schedule. Tasks and Meetings stay scoped to your personal involvement or the active Project.'
  },
  {
    id: 'people_permissions',
    category: 'People, Teams & Permissions',
    title: 'Organisation Role vs Project Access',
    summary:
      'Organisation Role (Member, Admin, Owner) is managed in People -> Manage Members and governs studio administration, while Project access controls per-Project visibility.',
    targetRoute: { view: 'people' },
    targetLabel: 'Open People'
  },
  {
    id: 'file_keyboard_actions',
    category: 'Files, Libraries & Storage',
    title: 'Rename a file or open its context menu',
    summary:
      'Focus the file or folder row and press F2 when Rename is available, or press Shift+F10 for contextual actions. Click elsewhere or press Escape to dismiss a menu. Use the visible Actions button on touch devices. File operations depend on your access to the storage location and on the platform.'
  },
  {
    id: 'creation_schedule_meetings',
    category: 'Tasks, Schedule & Reminders',
    title: 'Create a Meeting, Event or Reminder',
    summary:
      'In Meetings, choose New Meeting. In Schedule, use New Event under Calendar or New Reminder under Reminders. Confirm the Project shown in the form before saving a Project item.'
  },
  {
    id: 'send_invitations',
    category: 'Tasks, Schedule & Reminders',
    title: 'Save, then Send invitations',
    summary:
      'Saving an Event or Meeting tells nobody. Choose Send to review who gets a new invitation, an update or a cancellation, and then confirm. People outside your Organisation get an email with a calendar file and a page where they can answer without an account.'
  },
  {
    id: 'repeating_items',
    category: 'Tasks, Schedule & Reminders',
    title: 'Change a repeating Event or Meeting',
    summary:
      'When you change, move, cancel or delete one, choose this one, this and future ones, or the entire series. In Week, drag an item to another day or hour, or drag its lower edge to change the end. With the keyboard, focus the item and press Alt with an arrow key.'
  },
  {
    id: 'recently_deleted_schedule',
    category: 'Tasks, Schedule & Reminders',
    title: 'Bring back a deleted Event or Meeting',
    summary: 'Open Recently deleted in Schedule or Meetings and choose Restore. Items stay there for 30 days. Restoring sends nothing.'
  },
  {
    id: 'item_attachments',
    category: 'Files, Libraries & Storage',
    title: 'Link a file to an Event or Meeting',
    summary:
      'Add attachment links a file that is already in a Project or the Library. It is not copied or uploaded, and the link gives nobody access to the file. People who cannot open the file see that there is one, but not its name.'
  },
  {
    id: 'brief_me',
    category: 'Search & AI',
    title: 'Brief Me and What Needs Attention?',
    summary:
      'Type either one in AI & Search. Brief Me lists what is due and planned today and in the next 7 days. What Needs Attention? lists overdue and upcoming Tasks, unassigned Tasks in a Project, and changes you have not sent. Both list current records by fixed rules. You can also type a reminder, for example "Remind me to call the client tomorrow at 5pm". Nothing is created until you save the form.'
  },
  {
    id: 'export_data',
    category: 'Files, Libraries & Storage',
    title: 'Export your data',
    summary:
      'Export Project Data is in the Project menu for people with Full Access. Owners and Admins export the Organisation from Organisation Settings. Everyone can export their own data from My Profile, Account & Security. The ZIP contains Creative Work OS records and a list of your files. The files stay in your own storage.'
  },
  {
    id: 'storage_libraries',
    category: 'Files, Libraries & Storage',
    title: 'Where your Project files are kept',
    summary:
      'Local Disk is built into the desktop app, so you can create a Project at once: choose New Project, type a name and choose where to save it. A network drive, Google Drive, OneDrive or Dropbox folder is optional. Owners and Admins connect them in Organisation Settings, Connections. Your files stay where they are, and Creative Work OS reads only the folders you choose. A folder on one computer is not available on another: open the Project there and choose Choose folder if you have a copy.'
  },
  {
    id: 'search_ai_evidence',
    category: 'Search & AI',
    title: 'Ask / Search Evidence & Privacy Boundaries',
    summary:
      'Ask / Search is private to your account, respects Project and provider permissions, covers supported accessible Creative Work OS records only (never external Gmail or Outlook mailboxes), and discloses incomplete coverage honestly.'
  }
];

function getAskScopeKey(r: WorkspaceRoute): string {
  if (r.view === 'project') return `project:${r.projectId}`;
  if (r.view === 'my_work') return `my_work:${r.section}`;
  return r.view;
}

function formatOriginBackLabel(r: WorkspaceRoute, projectName?: string): string {
  switch (r.view) {
    case 'home':
      return 'Back to Home';
    case 'my_work':
      return '← Back to My Work';
    case 'projects_browser':
      return '← Back to Projects';
    case 'project':
      return `← Back to ${projectName ?? 'Project'}`;
    case 'chat':
      return '← Back to Chat';
    case 'library':
      return '← Back to Library';
    case 'people':
      return '← Back to People';
    case 'contacts':
      return '← Back to Contacts';
    case 'org_settings':
      return '← Back to Organisation Settings';
    case 'profile':
      return '← Back to Profile';
    case 'notifications':
      return '← Back to Notifications';
    case 'help':
      return '← Back to Help & Guides';
  }
}

function getDesktopBridge(): CreativeWorkDesktopApi | null {
  const w = window as unknown as { creativeWorkDesktop?: CreativeWorkDesktopApi };
  return w.creativeWorkDesktop ?? null;
}

function readInitialUrlIntent(): {
  inviteToken: string | null;
  verifyToken: string | null;
  resetToken: string | null;
  emailChangeToken: string | null;
  callbackCode: string | null;
  callbackState: string | null;
  callbackError: string | null;
  deepLinkPath: string | null;
  initialMode: AuthEntryIntent;
} {
  if (typeof window === 'undefined') {
    return {
      inviteToken: null,
      verifyToken: null,
      resetToken: null,
      emailChangeToken: null,
      callbackCode: null,
      callbackState: null,
      callbackError: null,
      deepLinkPath: null,
      initialMode: 'signin'
    };
  }
  const url = new URL(window.location.href);
  const inviteToken = url.searchParams.get('invite');
  const verifyToken = url.searchParams.get('verify');
  const resetToken = url.searchParams.get('reset');
  const modeParam = url.searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const callbackCode = url.pathname === '/auth/callback' ? url.searchParams.get('code') : null;
  const callbackState = url.pathname === '/auth/callback' ? url.searchParams.get('state') : null;
  const callbackError = url.pathname === '/auth/callback' ? url.searchParams.get('error') : null;
  const rawNext = url.searchParams.get('next');
  const pathCandidate =
    rawNext ?? (url.pathname !== '/' && url.pathname !== '/auth/callback' ? url.pathname : null);

  return {
    inviteToken,
    verifyToken,
    resetToken,
    emailChangeToken: url.searchParams.get('verify-email-change'),
    callbackCode,
    callbackState,
    callbackError,
    deepLinkPath: sanitizeProtectedDeepLinkPath(pathCandidate),
    initialMode: modeParam
  };
}

interface ProofOutcome { returnTo: PendingProof['returnTo']; notice: { tone: 'success' | 'error'; text: string } }
const inFlightProofs = new Map<string, Promise<ProofOutcome>>();
const inFlightPkceExchanges = new Map<
  string,
  Promise<{
    res: EstablishSessionApiResponse;
    inviteToken: string | null;
    deepLinkPath: string | null;
  }>
>();

export const App: React.FC = () => {
  const [session, reset] = React.useReducer((value: number) => value + 1, 0);
  return <ApplicationSession key={session} resetSession={reset} />;
};

const ApplicationSession: React.FC<{ resetSession: () => void }> = ({ resetSession }) => {
  const desktopBridge = getDesktopBridge();
  const [initialIntent] = useState(() => readInitialUrlIntent());

  const [stage, setStage] = useState<PreHomeStage>('loading');
  const [authMode, setAuthMode] = useState<AuthEntryIntent>(initialIntent.initialMode);
  const [entryEmail, setEntryEmail] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingBrowserAuth, setAwaitingBrowserAuth] = useState(false);
  /** Result of a confirmation that finished while the page was away at the provider. */
  const [accountNotice, setAccountNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(initialIntent.inviteToken);
  const [pendingDeepLink, setPendingDeepLink] = useState<string | null>(initialIntent.deepLinkPath);
  const [invitationLookup, setInvitationLookup] = useState<InvitationLookupResponse | null>(null);

  const [verificationExpiredInvalid, setVerificationExpiredInvalid] = useState<'expired' | 'invalid' | null>(null);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);

  const [resetToken, setResetToken] = useState<string | null>(initialIntent.resetToken);
  const [resetInvalid, setResetInvalid] = useState(false);
  const [forgotAckMessage, setForgotAckMessage] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const [bootstrap, setBootstrap] = useState<PostAuthBootstrapResponse | null>(null);
  const [createOrgName, setCreateOrgName] = useState('');
  const [createOrgIdemKey, setCreateOrgIdemKey] = useState<string>(() => crypto.randomUUID());
  const [createOrgError, setCreateOrgError] = useState<string | null>(null);

  // Authenticated workspace state resolved from backend bootstrap
  const [orgName, setOrgName] = useState<string | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [orgGeneralSettings, setOrgGeneralSettings] = useState<OrgGeneralSettingsData | null>(null);
  const [ownerEntitlementExpiresAt, setOwnerEntitlementExpiresAt] = useState<string | null>(null);
  const [ownerTrialEndsAt, setOwnerTrialEndsAt] = useState<string | null>(null);
  const [dismissedExpiryKeys, setDismissedExpiryKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('cwos-dismissed-expiry-reminders');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'cwos-dismissed-expiry-reminders') return;
      try {
        const parsed = e.newValue ? JSON.parse(e.newValue) : [];
        if (Array.isArray(parsed)) {
          setDismissedExpiryKeys(parsed.filter((x): x is string => typeof x === 'string'));
        }
      } catch {
        // Ignore malformed storage update
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const [bootstrapStageText, setBootstrapStageText] = useState<string>('Restoring session...');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [membershipId, setMembershipId] = useState<string | null>(null);
  const [orgLifecycle, setOrgLifecycle] = useState<OrganisationLifecycle>('active');
  const [role, setRole] = useState<OrganisationRole>('member');
  const [isPrimaryOwner, setIsPrimaryOwner] = useState(false);
  const [userEmail, setUserEmail] = useState<string>('');
  const [deepLinkMessage, setDeepLinkMessage] = useState<string | null>(null);

  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [accountIdState, setAccountIdState] = useState<string | null>(null);
  const shortcutPreferences = useAccountWorkspaceShortcuts(accountIdState, Boolean(desktopBridge));
  const [shortcutPreferenceError, setShortcutPreferenceError] = useState(false);
  const [appearance, setAppearance] = useState<AppearanceMode>(() => {
    try {
      const saved = localStorage.getItem('cwos-appearance-preference');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // Optional preference
    }
    return 'system';
  });
  const [homeLayout, setHomeLayoutState] = useState<HomeLayoutOption>(() => {
    try {
      const saved = localStorage.getItem('cwos-home-layout-preference');
      if (saved === 'current' || saved === 'split_launcher' || saved === 'adaptive_home') return saved;
    } catch {
      // Optional preference
    }
    return 'current';
  });
  const setHomeLayout = useCallback((next: HomeLayoutOption) => {
    setHomeLayoutState(next);
    try {
      localStorage.setItem('cwos-home-layout-preference', next);
    } catch {
      // Optional preference
    }
  }, []);
  const [companionMode, setCompanionMode] = useState<AICompanionMode>('hidden');
  const [floatingAiOpen, setFloatingAiOpen] = useState(false);
  const [storageOverview, setStorageOverview] = useState<StorageOverviewData | null>(null);
  const [projectLocation, setProjectLocation] = useState<ProjectLocationValue>(DEFAULT_PROJECT_LOCATION);
  const [choosingFolder, setChoosingFolder] = useState(false);
  const lastCompanionWidthRef = useRef<'docked' | 'expanded'>('docked');
  const prevRouteViewRef = useRef<string>('home');
  const [route, updateRoute] = useState<WorkspaceRoute>({ view: 'home' });
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 768px)').matches);
  const [desktopSidebar, setDesktopSidebar] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sidebarOpen = mobile ? drawerOpen : desktopSidebar;
  const toggleSidebar = () => {
    if (mobile) setDrawerOpen(!drawerOpen);
    else {
      setDesktopSidebar(!desktopSidebar);
      try { localStorage.setItem('cwos-sidebar-' + membershipId, String(!desktopSidebar)); } catch { /* optional preference */ }
    }
  };
  useEffect(() => {
    try { setDesktopSidebar(localStorage.getItem('cwos-sidebar-' + membershipId) !== 'false'); } catch { /* optional preference */ }
  }, [membershipId]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 768px)');
    const change = () => { setMobile(media.matches); setDrawerOpen(false); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [consolidatedNotices, setConsolidatedNotices] = useState<ConsolidatedNotice[] | null>(null);
  const unreadCount = consolidatedNotices?.filter(n => !n.readAt).length ?? 0;
  const panel = React.useRef<HTMLDivElement>(null);
  const [myProfile, setMyProfile] = useState<MemberDetailsViewModel | null>(null);
  const [profileName, setProfileName] = useState('');
  const [profileProviderIdentity, setProfileProviderIdentity] = useState<string | null>(null);
  const [profileDesignation, setProfileDesignation] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftDesignation, setDraftDesignation] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [leaveOrgConfirmOpen, setLeaveOrgConfirmOpen] = useState(false);
  const [leaveOrgError, setLeaveOrgError] = useState<string | null>(null);
  const [helpSearchQuery, setHelpSearchQuery] = useState('');
  const [activePinId, setActivePinId] = useState<string | null>(null);

  const [askOpen, setAskOpen] = useState(false);

  useEffect(() => {
    const prev = prevRouteViewRef.current;
    prevRouteViewRef.current = route.view;
    if (homeLayout !== 'adaptive_home') return;
    if (prev === 'home' && route.view !== 'home' && askOpen) {
      setCompanionMode(lastCompanionWidthRef.current);
      setAskOpen(false);
    } else if (prev !== 'home' && route.view === 'home') {
      if (companionMode === 'docked' || companionMode === 'expanded') {
        setAskOpen(true);
      } else {
        setAskOpen(false);
      }
    }
  }, [route.view, homeLayout, askOpen, companionMode]);

  useEffect(() => {
    setCompanionMode('hidden');
  }, [orgId]);
  const [threadsByScope, setThreadsByScope] = useState<Record<string, ConversationThread[]>>({});
  const [activeThreadIdByScope, setActiveThreadIdByScope] = useState<Record<string, string | null>>({});
  const scopeKey = getAskScopeKey(route);
  const scopeThreads = threadsByScope[scopeKey] ?? [];
  const activeThreadId = scopeKey in activeThreadIdByScope ? activeThreadIdByScope[scopeKey] : scopeThreads[0]?.id;
  const activeThread = scopeThreads.find((t) => t.id === activeThreadId) ?? null;

  const updateTurnInScope = useCallback(
    (targetScopeKey: string, threadId: string, turnId: string, updater: (turn: ConversationTurn) => ConversationTurn) => {
      setThreadsByScope((prev) => {
        const list = prev[targetScopeKey] ?? [];
        const updatedList = list.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                updatedAt: new Date().toISOString(),
                turns: thread.turns.map((turn) => (turn.id === turnId ? updater(turn) : turn))
              }
            : thread
        );
        return { ...prev, [targetScopeKey]: updatedList };
      });
    },
    []
  );

  // One status per list. `scope` is the Project a shared list was last loaded for, so switching
  // Projects shows loading instead of the previous Project's records.
  const [listStates, setListStates] = useState<Record<string, { scope: string; status: 'ready' | 'error' }>>({});
  const markList = useCallback((key: string, status: 'ready' | 'error', scope = '') => {
    setListStates((prev) => {
      const current = prev[key];
      // A failed refresh keeps records that already loaded.
      if (current?.scope === scope && (current.status === status || current.status === 'ready')) return prev;
      return { ...prev, [key]: { scope, status } };
    });
  }, []);
  const listState = (key: string, scope = ''): ListLoadState => {
    const current = listStates[key];
    return current?.scope === scope ? current.status : isOffline ? 'offline' : 'loading';
  };
  const reloadList = (key: string, run: () => Promise<unknown>) => {
    setListStates(({ [key]: _failed, ...rest }) => rest);
    void run();
  };

  const chatClient = useMemo(
    () => (accountIdState && orgId && stage === 'workspace' ? createChatClient(accountIdState, orgId) : null),
    [accountIdState, orgId, stage]
  );
  const [unreadChat, setUnreadChat] = useState(0);
  const chatReachable = !isOffline;
  useEffect(() => {
    setUnreadChat(0);
    if (!chatClient || !chatReachable) return;
    const unsubscribe = chatClient.api.subscribe((event) => { if (event.type === 'unread') setUnreadChat(event.unread); });
    chatClient.start();
    return () => { unsubscribe(); chatClient.stop(); };
  }, [chatClient, chatReachable]);

  /** Opens the normal form with what the person wrote. Set further down, where the forms live. */
  const directRequestRef = React.useRef<(request: Extract<DirectRequest, { kind: 'reminder' | 'new_project' }>, projectId: string | null) => void>(() => undefined);
  const searchGeneration = React.useRef(0);
  const activeSearchControllerRef = React.useRef<AbortController | null>(null);
  const knownAuthority = React.useRef('');
  /** Goes up when this person's access may have changed, and makes the open lists read again. */
  const [accessVersion, setAccessVersion] = useState(0);
  const runSearchForTurn = useCallback(
    async (params: {
      targetScopeKey: string;
      threadId: string;
      turnId: string;
      query: string;
      projectId?: string;
      askRequested: boolean;
      files?: ComposerFile[];
    }) => {
      const { targetScopeKey, threadId, turnId, query, projectId, askRequested, files } = params;
      if (isOffline) {
        updateTurnInScope(targetScopeKey, threadId, turnId, (t) => ({
          ...t,
          askRequested,
          status: 'offline'
        }));
        return;
      }
      if (askRequested && orgLifecycle === 'restricted') {
        updateTurnInScope(targetScopeKey, threadId, turnId, (t) => ({
          ...t,
          askRequested: true,
          status: 'restricted_ai'
        }));
        return;
      }

      const today = localDateTime(Date.now()).slice(0, 10);
      const direct = askRequested ? null : readDirectRequest(query, today);
      const deferred = detectDeferredAiCapability(query);
      const settle = (patch: Partial<ConversationTurn>) => updateTurnInScope(targetScopeKey, threadId, turnId, (t) => ({ ...t, status: 'ready', errorMessage: undefined, ...patch }));
      if (deferred.deferred && !files?.length) {
        settle({ direct: true, offerBrief: true, answer: 'This is not available yet. Creative Work OS does not keep a history it could summarise reliably. Brief Me shows where things stand now.' });
        return;
      }
      if (direct?.kind === 'reminder' || direct?.kind === 'new_project') {
        if (orgLifecycle !== 'active') settle({ direct: true, answer: 'Your Organisation is read-only, so nothing new can be created.' });
        else {
          settle({ direct: true, answer: direct.kind === 'reminder' ? 'Check the reminder, then choose Save. Nothing is created until you do.' : 'Check the new Project, then choose Create. Nothing is created until you do.' });
          directRequestRef.current(direct, projectId ?? null);
        }
        return;
      }

      const generation = searchGeneration.current;
      activeSearchControllerRef.current?.abort();
      const controller = new AbortController();
      activeSearchControllerRef.current = controller;
      try {
        if (direct?.kind === 'overview') {
          const overview = await webApiClient.getWorkOverview(direct.overview, projectId, controller.signal);
          if (generation !== searchGeneration.current) return;
          const span = `${formatDate(overview.from)} to ${formatDate(overview.to)}`;
          settle({
            direct: true, sections: overview.sections, evidence: overview.sections.flatMap((section) => section.items),
            answer: overview.sections.length
              ? `${projectId ? 'This Project' : 'Your work'}, ${span}. Taken from current Tasks, Events and Meetings${direct.overview === 'attention' ? ' by fixed rules' : ''}.`
              : `No ${direct.overview === 'attention' ? 'overdue, upcoming or unsent items' : 'Tasks, Events or Meetings'} match for ${span}. This covers Tasks, Events and Meetings only.`
          });
          return;
        }
        const result = files?.length
          ? await webApiClient.askWithFiles(query, projectId, files, controller.signal, turnId)
          : await webApiClient.queryWorkspace(query, projectId, askRequested, controller.signal, turnId);
        if (generation !== searchGeneration.current) return;
        updateTurnInScope(targetScopeKey, threadId, turnId, (t) => ({
          ...t,
          askRequested,
          status: 'ready',
          answer: result.answer ?? t.answer,
          evidence: result.evidence,
          sections: undefined,
          nasDefaultPolicy: result.nasDefaultPolicy ?? t.nasDefaultPolicy,
          errorMessage: undefined
        }));
      } catch (err) {
        if (generation !== searchGeneration.current) return;
        if (controller.signal.aborted) {
          updateTurnInScope(targetScopeKey, threadId, turnId, (t) =>
            t.status === 'loading' ? { ...t, askRequested, status: 'cancelled' } : t);
          return;
        }
        if (err instanceof ApiClientError && err.code === 'RESTRICTED_READ_ONLY') {
          updateTurnInScope(targetScopeKey, threadId, turnId, (t) => ({
            ...t,
            askRequested: true,
            status: 'restricted_ai'
          }));
          return;
        }
        updateTurnInScope(targetScopeKey, threadId, turnId, (t) => ({
          ...t,
          askRequested,
          status: 'error',
          errorMessage: err instanceof Error ? err.message : 'Workspace search is unavailable.'
        }));
      } finally {
        if (activeSearchControllerRef.current === controller) {
          activeSearchControllerRef.current = null;
        }
      }
    },
    [isOffline, orgLifecycle, updateTurnInScope]
  );

  /** Files for questions that are still open, so Try again can resend them. Gone on reload. */
  const turnFiles = React.useRef(new Map<string, ComposerFile[]>());
  const submitQuery = (q: string, files?: ComposerFile[]) => {
    const targetScopeKey = getAskScopeKey(route);
    const projectId = route.view === 'project' ? route.projectId : undefined;
    const turnId = crypto.randomUUID();
    const newTurn: ConversationTurn = {
      id: turnId,
      query: q,
      askedAt: new Date().toISOString(),
      askRequested: Boolean(files?.length),
      fileNames: files?.map((f) => f.file.name),
      status: isOffline ? 'offline' : 'loading',
      evidence: []
    };

    let targetThreadId = askOpen ? (activeThreadIdByScope[targetScopeKey] ?? null) : null;
    if (!targetThreadId) {
      targetThreadId = crypto.randomUUID();
      const createdThread: ConversationThread = {
        id: targetThreadId,
        title: q.length > 42 ? `${q.slice(0, 42)}…` : q,
        scopeKey: targetScopeKey,
        updatedAt: new Date().toISOString(),
        turns: [newTurn]
      };
      setThreadsByScope((prev) => ({
        ...prev,
        [targetScopeKey]: [createdThread, ...(prev[targetScopeKey] ?? [])]
      }));
      setActiveThreadIdByScope((prev) => ({ ...prev, [targetScopeKey]: targetThreadId }));
    } else {
      setThreadsByScope((prev) => ({
        ...prev,
        [targetScopeKey]: (prev[targetScopeKey] ?? []).map((th) =>
          th.id === targetThreadId
            ? { ...th, updatedAt: new Date().toISOString(), turns: [...th.turns, newTurn] }
            : th
        )
      }));
    }

    setAskOpen(true);
    // Only the latest question can be retried with its files, which keeps them out of memory afterwards.
    turnFiles.current.clear();
    if (files?.length) turnFiles.current.set(turnId, files);
    void runSearchForTurn({
      targetScopeKey,
      threadId: targetThreadId,
      turnId,
      query: q,
      projectId,
      askRequested: Boolean(files?.length),
      files
    });
  };
  const historyScope = React.useRef(crypto.randomUUID());
  const setRoute = (next: WorkspaceRoute) => {
    activeSearchControllerRef.current?.abort();
    if (stage === 'workspace' && JSON.stringify(next) !== JSON.stringify(route)) {
      history.pushState({ workspace: historyScope.current, route: next }, '');
    } else if (stage !== 'workspace') {
      history.replaceState({ workspace: historyScope.current, route: next }, '');
    }
    setAskOpen(false); setDrawerOpen(false); setNotificationsOpen(false); setAccountNotice(null); setTaskDrillDown(null); updateRoute(next);
  };
  useEffect(() => {
    if (stage !== 'workspace') return;
    const back = (e: PopStateEvent) => {
      setAskOpen(false); setDrawerOpen(false); setNotificationsOpen(false);
      updateRoute(e.state?.workspace === historyScope.current ? e.state.route : { view: 'home' });
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [stage]);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectSectionId, setNewProjectSectionId] = useState('');
  const [newProjectSubsectionId, setNewProjectSubsectionId] = useState('');
  const [newProjectDraftId, setNewProjectDraftId] = useState<string>(() => crypto.randomUUID());
  const [newProjectSubmitting, setNewProjectSubmitting] = useState(false);
  const [newProjectError, setNewProjectError] = useState<string | null>(null);
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [sections, setSections] = useState<HierarchySectionItem[]>([]);
  const [subsections, setSubsections] = useState<HierarchySubsectionItem[]>([]);
  const [projectsLifecycleFilter, setProjectsLifecycleFilter] =
    useState<ProjectLifecycleState>('active');
  const [expandedHierarchySections, setExpandedHierarchySections] = useState<
    Record<string, boolean>
  >({});
  const [expandedHierarchySubsections, setExpandedHierarchySubsections] = useState<
    Record<string, boolean>
  >({});
  const [projectTeamData, setProjectTeamData] = useState<ProjectTeamViewData | null>(null);
  const [projectTeamLoading, setProjectTeamLoading] = useState(false);
  const [projectTeamError, setProjectTeamError] = useState<string | null>(null);
  const [projectActionError, setProjectActionError] = useState<string | null>(null);
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null);
  const { message } = AntApp.useApp();

  const DEFAULT_WS_PREFS: WorkSpaceViewPreferences = {
    showFolderCounts: true,
    sortBy: 'name',
    columnOrder: ['description', 'stage', 'progress', 'referenceNumber', 'application'],
    columnWidths: {},
    expandedFolderKeys: []
  };
  const [workSpaceEntries, setWorkSpaceEntries] = useState<WorkSpaceEntryItem[]>([]);
  const [workSpaceConnections, setWorkSpaceConnections] = useState<WorkSpaceConnectionSummary[]>([]);
  /** The Project's folder on another computer, when this one has none for it. */
  const [folderElsewhere, setFolderElsewhere] = useState<string | null>(null);
  const [folderToMap, setFolderToMap] = useState<{ projectId: string; selectionToken: string; path: string } | null>(null);
  const [workSpaceApprovedStages, setWorkSpaceApprovedStages] = useState<WorkSpaceApprovedStage[]>([]);
  const [orgStageSettings, setOrgStageSettings] = useState<OrgStageConfigItem[]>([]);
  const [orgStageSettingsLoading, setOrgStageSettingsLoading] = useState(false);
  const saveStudioStages = async (stages: Array<{ label: string; sortOrder: number; isActive: boolean }>) => {
    const updated = await webApiClient.updateOrgWorkSpaceStages(stages);
    setOrgStageSettings(updated.stages);
    setWorkSpaceApprovedStages(updated.stages.filter((stage) => stage.isActive)
      .map(({ id, label, sortOrder }) => ({ id, label, sortOrder })));
  };
  const [orgManagedConnections, setOrgManagedConnections] = useState<OrgManagedConnectionItem[]>([]);
  const [orgConnectionsLoading, setOrgConnectionsLoading] = useState(false);
  const [workSpaceDashboardSummary, setWorkSpaceDashboardSummary] = useState<
    WorkSpaceDashboardSummaryView | undefined
  >(undefined);
  const [workSpaceLoading, setWorkSpaceLoading] = useState(false);
  const [workSpaceActionError, setWorkSpaceActionError] = useState<string | null>(null);
  const [workSpaceIncludeHidden, setWorkSpaceIncludeHidden] = useState(false);
  const [workSpaceConflict, setWorkSpaceConflict] = useState<WorkSpaceConflictPrompt | null>(null);
  const [workSpaceClipboard, setWorkSpaceClipboard] = useState<{
    intent: 'cut' | 'copy';
    sourceIdentityId: string;
    connectionId: string;
    displayName: string;
  } | null>(null);
  const [workSpacePreferences, setWorkSpacePreferences] =
    useState<WorkSpaceViewPreferences>(DEFAULT_WS_PREFS);
  const [temporaryDashboardFilter, setTemporaryDashboardFilter] =
    useState<WorkSpaceFilterState | null>(null);
  const [userPins, setUserPins] = useState<QuickAccessPinItem[]>([]);

  const refreshQuickAccessPins = useCallback(async () => {
    if (isOffline) return;
    try {
      const res = await webApiClient.listPersonalPins();
      setUserPins(
        res.pins.map((p) => ({
          id: p.id,
          targetKind: p.targetKind,
          targetId: p.targetId,
          projectId: p.projectId,
          label: p.label,
          sortOrder: p.sortOrder,
          status: p.status,
          sectionScope: p.sectionScope,
          isFolder: p.isFolder
        }))
      );
    } catch {
      // Preserve existing state on transient fetch error
    }
  }, [isOffline]);

  const pinnedProjectIds = useMemo(
    () => new Set(userPins.filter((p) => p.targetKind === 'project').map((p) => p.targetId)),
    [userPins]
  );

  const pinnedSourceEntryIds = useMemo(
    () => new Set(userPins.filter((p) => p.targetKind !== 'project').map((p) => p.targetId)),
    [userPins]
  );

  const pinOpInFlightRef = useRef<Set<string>>(new Set());

  const handleToggleQuickAccessPin = useCallback(
    async (params: {
      targetKind:
        | 'project'
        | 'work_space_file'
        | 'work_space_folder'
        | 'project_library_item'
        | 'organisation_library_item'
        | 'project_document';
      targetId: string;
      projectId?: string | null;
      label: string;
      currentlyPinned: boolean;
    }) => {
      if (orgLifecycle === 'restricted' || isOffline) return;
      const opKey = params.targetId;
      if (pinOpInFlightRef.current.has(opKey)) return;
      pinOpInFlightRef.current.add(opKey);
      try {
        if (params.currentlyPinned) {
          const existing = userPins.find(
            (p) =>
              p.targetId === params.targetId &&
              (p.targetKind === params.targetKind || p.targetKind === 'source_inclusion')
          );
          if (existing) {
            await webApiClient.removePersonalPin(existing.id);
          } else {
            await webApiClient.removePersonalPinByTarget(params.targetKind, params.targetId);
          }
          setUserPins((prev) =>
            prev.filter(
              (p) =>
                !(
                  p.targetId === params.targetId &&
                  (p.targetKind === params.targetKind || p.targetKind === 'source_inclusion')
                )
            )
          );
          setWorkSpaceEntries((prev) =>
            prev.map((e) => (e.inclusionId === params.targetId ? { ...e, pinned: false } : e))
          );
        } else {
          await webApiClient.createPersonalPin({
            targetKind: params.targetKind,
            targetId: params.targetId,
            projectId: params.projectId ?? null,
            labelSnapshot: params.label
          });
          setWorkSpaceEntries((prev) =>
            prev.map((e) => (e.inclusionId === params.targetId ? { ...e, pinned: true } : e))
          );
          await refreshQuickAccessPins();
        }
      } finally {
        pinOpInFlightRef.current.delete(opKey);
      }
    },
    [isOffline, orgLifecycle, userPins, refreshQuickAccessPins]
  );

  const handleUnpinQuickAccessItem = useCallback(
    async (pin: QuickAccessPinItem) => {
      if (orgLifecycle === 'restricted' || isOffline) return;
      if (pinOpInFlightRef.current.has(pin.targetId)) return;
      pinOpInFlightRef.current.add(pin.targetId);
      const previous = userPins;
      const previousWorkSpace = workSpaceEntries;
      setUserPins((prev) => prev.filter((item) => item.id !== pin.id));
      setWorkSpaceEntries((prev) =>
        prev.map((e) => (e.inclusionId === pin.targetId ? { ...e, pinned: false } : e))
      );
      setActivePinId((prev) => (prev === pin.id ? null : prev));
      try {
        await webApiClient.removePersonalPin(pin.id);
      } catch {
        setUserPins(previous);
        setWorkSpaceEntries(previousWorkSpace);
      } finally {
        pinOpInFlightRef.current.delete(pin.targetId);
      }
    },
    [isOffline, orgLifecycle, userPins, workSpaceEntries]
  );

  const handleReorderQuickAccess = useCallback(
    async (orderedPinIds: string[]) => {
      if (orgLifecycle === 'restricted') return;
      const previous = userPins;
      const byId = new Map(userPins.map((p) => [p.id, p]));
      const reordered: QuickAccessPinItem[] = [];
      orderedPinIds.forEach((id, idx) => {
        const item = byId.get(id);
        if (item) reordered.push({ ...item, sortOrder: idx });
      });
      if (reordered.length > 0) setUserPins(reordered);
      try {
        await webApiClient.reorderPersonalPins(orderedPinIds);
      } catch {
        setUserPins(previous);
      }
    },
    [orgLifecycle, userPins]
  );

  const handleCopyQuickAccessLink = useCallback((pin: QuickAccessPinItem) => {
    const origin = window.location.origin;
    let url = `${origin}/my-work/my_projects`;
    if (pin.targetKind === 'project') {
      url = `${origin}/projects/${pin.targetId}`;
    } else if (pin.targetKind === 'organisation_library_item' || pin.sectionScope === 'organisation_library') {
      url = `${origin}/library`;
    } else if (pin.projectId) {
      if (pin.targetKind === 'project_library_item' || pin.sectionScope === 'project_library') {
        url = `${origin}/projects/${pin.projectId}/library`;
      } else if (pin.targetKind === 'project_document' || pin.sectionScope === 'project_documents') {
        url = `${origin}/projects/${pin.projectId}/overview`;
      } else {
        url = `${origin}/projects/${pin.projectId}/work-space`;
      }
    }
    void navigator.clipboard?.writeText(url).catch(() => undefined);
  }, []);

  const handleOpenQuickAccessItem = useCallback(
    async (pin: QuickAccessPinItem) => {
      setAskOpen(false);
      // 1. Project -> open Project in its default Work Space destination
      if (pin.targetKind === 'project') {
        setActivePinId(pin.id);
        setRoute({
          view: 'project',
          origin: 'my_work',
          projectId: pin.targetId,
          destination: 'work_space',
          dashboardOpen: false
        });
        return;
      }

      const scope: 'work_space' | 'project_documents' | 'project_library' | 'organisation_library' =
        pin.sectionScope === 'project_documents' || pin.targetKind === 'project_document'
          ? 'project_documents'
          : pin.sectionScope === 'project_library' || pin.targetKind === 'project_library_item'
            ? 'project_library'
            : pin.sectionScope === 'organisation_library' || pin.targetKind === 'organisation_library_item'
              ? 'organisation_library'
              : 'work_space';

      const isFolder = pin.targetKind === 'work_space_folder' || Boolean(pin.isFolder);

      // 2. File on Desktop -> execute established native file-opening pathway
      if (!isFolder && desktopBridge) {
        const ctxId = scope === 'organisation_library' ? orgId : pin.projectId;
        if (ctxId) {
          try {
            const listed = await desktopBridge.listSourceEntries({
              contextId: ctxId,
              sectionScope: scope,
              includeHidden: true
            });
            const match = listed.entries.find(
              (e) =>
                e.primaryInclusionId === pin.targetId ||
                e.overlappingInclusionIds.includes(pin.targetId) ||
                e.sourceIdentityId === pin.targetId
            );
            if (match && !match.isDirectory) {
              await desktopBridge.openVerifiedSource({
                sourceIdentityId: match.sourceIdentityId,
                contextId: ctxId
              });
              return;
            }
          } catch (err) {
            setWorkSpaceActionError(
              err instanceof Error ? err.message : 'Unable to open pinned file'
            );
          }
        }
      }

      // 3. Folder or Web/fallback -> open exact owning workspace directly
      if (scope === 'organisation_library') {
        setActivePinId(pin.id);
        setRoute({ view: 'library' });
      } else if (pin.projectId) {
        setActivePinId(pin.id);
        if (scope === 'project_documents') {
          setRoute({
            view: 'project',
            origin: 'my_work',
            projectId: pin.projectId,
            destination: 'overview',
            dashboardOpen: false
          });
        } else if (scope === 'project_library') {
          setRoute({
            view: 'project',
            origin: 'my_work',
            projectId: pin.projectId,
            destination: 'project_library',
            dashboardOpen: false
          });
        } else {
          setRoute({
            view: 'project',
            origin: 'my_work',
            projectId: pin.projectId,
            destination: 'work_space',
            dashboardOpen: false
          });
        }
      }
    },
    [desktopBridge, orgId]
  );

  const refreshOrgSettingsData = useCallback(async () => {
    if (isOffline || (role !== 'admin' && role !== 'owner') || !orgId) return;
    setOrgStageSettingsLoading(true);
    setOrgConnectionsLoading(true);
    try {
      const [stagesRes, connsRes, settingsRes] = await Promise.all([
        webApiClient.getOrgWorkSpaceStages(true),
        webApiClient.listConnectionsByScope('organisation'),
        webApiClient.getOrgSettings(orgId).catch(() => null)
      ]);
      setOrgStageSettings(stagesRes.stages);
      setWorkSpaceApprovedStages(
        stagesRes.stages
          .filter((s) => s.isActive)
          .map((s) => ({ id: s.id, label: s.label, sortOrder: s.sortOrder }))
      );
      setOrgManagedConnections(connsRes.connections);
      if (settingsRes && typeof settingsRes === 'object' && 'general' in settingsRes) {
        const g = (settingsRes as { general?: Partial<OrgGeneralSettingsData> }).general;
        if (g) {
          setOrgGeneralSettings({
            displayName: g.displayName ?? orgName ?? '',
            logoUrl: g.logoUrl ?? null,
            website: g.website ?? '',
            contactEmail: g.contactEmail ?? '',
            phoneNumber: g.phoneNumber ?? '',
            address: g.address ?? ''
          });
          setOrgLogoUrl(g.logoUrl ?? null);
        }
      }
    } catch {
      // Optional refresh failure leaves current panel state cleanly intact
    } finally {
      setOrgStageSettingsLoading(false);
      setOrgConnectionsLoading(false);
    }
  }, [isOffline, role, orgId, orgName]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'org_settings') {
      void refreshOrgSettingsData();
    }
  }, [stage, route, refreshOrgSettingsData]);

  /** Folders on this computer come from the desktop app, so this also works without internet. */
  const refreshStorageOverview = useCallback(async () => {
    if (!desktopBridge) return;
    setStorageOverview(await desktopBridge.getStorageOverview().catch(() => null));
  }, [desktopBridge]);

  const connectionsOpen = route.view === 'org_settings' && route.tab === 'connections';
  useEffect(() => {
    if (stage === 'workspace' && (connectionsOpen || newProjectOpen)) void refreshStorageOverview();
  }, [stage, connectionsOpen, newProjectOpen, refreshStorageOverview]);

  useEffect(() => {
    // Until UX-101 the browser kept its own storage list. It was never verified by this computer.
    try { localStorage.removeItem('cwos-storage-connections'); } catch { /* nothing to clean up */ }
  }, []);

  const copyProjectLink = (projectId: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/projects/${projectId}`).then(
      () => message.success('Link copied. It opens only for people who can already see this Project.'), () => message.error('The link could not be copied.'));
  };
  const openNewProjectDialog = useCallback(() => {
    setNewProjectName('');
    setNewProjectSectionId('');
    setNewProjectSubsectionId('');
    setNewProjectDraftId(crypto.randomUUID());
    setProjectLocation(DEFAULT_PROJECT_LOCATION);
    setNewProjectError(null);
    setNewProjectSubmitting(false);
    setNewProjectOpen(true);
  }, []);

  useWorkspaceShortcut(
    'createProject',
    stage === 'workspace' && route.view === 'projects_browser' && orgLifecycle !== 'restricted' &&
      !newProjectOpen && !askOpen && !notificationsOpen,
    openNewProjectDialog
  );

  const canNavigateByShortcut = stage === 'workspace' && !newProjectOpen && !notificationsOpen;
  const navigateByShortcut = (next: WorkspaceRoute) => {
    // Leaving must not throw away something being written. Search and Chat keep their own drafts.
    const editing = Array.from(document.querySelectorAll<HTMLElement>('main [contenteditable="true"], main form:not([role="search"]) input:not([type="search"]), main form:not([role="search"]) textarea'))
      .some((field) => field.getClientRects().length > 0 && !field.closest('.cw-chat'));
    if (editing) return;
    setActivePinId(null);
    setRoute(next);
  };
  const canOpenSettings = role === 'admin' || role === 'owner';
  useWorkspaceShortcut('goHome', canNavigateByShortcut, () => navigateByShortcut({ view: 'home' }));
  useWorkspaceShortcut('goMyWork', canNavigateByShortcut, () => navigateByShortcut({ view: 'my_work', section: 'my_projects' }));
  useWorkspaceShortcut('goTasks', canNavigateByShortcut, () => navigateByShortcut({ view: 'my_work', section: 'tasks' }));
  useWorkspaceShortcut('goBoards', canNavigateByShortcut, () => navigateByShortcut({ view: 'my_work', section: 'boards' }));
  useWorkspaceShortcut('goSchedule', canNavigateByShortcut, () => navigateByShortcut({ view: 'my_work', section: 'schedule' }));
  useWorkspaceShortcut('goMeetings', canNavigateByShortcut, () => navigateByShortcut({ view: 'my_work', section: 'meetings' }));
  useWorkspaceShortcut('goLibrary', canNavigateByShortcut, () => navigateByShortcut({ view: 'library' }));
  useWorkspaceShortcut('goHelp', canNavigateByShortcut, () => navigateByShortcut({ view: 'help' }));
  useWorkspaceShortcut('goChat', canNavigateByShortcut, () => navigateByShortcut({ view: 'chat' }));
  useWorkspaceShortcut('goProjects', canNavigateByShortcut, () => navigateByShortcut({ view: 'projects_browser' }));
  useWorkspaceShortcut('goPeople', canNavigateByShortcut, () => navigateByShortcut({ view: 'people' }));
  useWorkspaceShortcut('goContacts', canNavigateByShortcut, () => navigateByShortcut({ view: 'contacts' }));
  useWorkspaceShortcut('goSettings', canNavigateByShortcut, () =>
    navigateByShortcut(canOpenSettings ? { view: 'org_settings', tab: 'general' } : { view: 'profile', tab: 'preferences' }));
  useWorkspaceShortcut('toggleSidebar', stage === 'workspace', toggleSidebar);
  useWorkspaceShortcut('goFiles', canNavigateByShortcut && route.view === 'project', () => {
    if (route.view === 'project') navigateByShortcut({ ...route, dashboardOpen: false, destination: 'work_space' });
  });
  useWorkspaceShortcut('openNotifications', stage === 'workspace' && !newProjectOpen, () => setNotificationsOpen(true));
  useWorkspaceShortcut('openProfile', canNavigateByShortcut, () => navigateByShortcut({ view: 'profile', tab: 'info' }));
  const [focusShortcutList, setFocusShortcutList] = useState(false);
  const [shortcutQuery, setShortcutQuery] = useState('');
  const shortcutSearchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focusShortcutList || route.view !== 'profile' || route.tab !== 'preferences') return;
    const field = shortcutSearchRef.current;
    if (!field) return;
    setFocusShortcutList(false);
    // Centred, so the sticky header never covers the search field.
    field.scrollIntoView({ block: 'center' });
    field.focus();
  });
  const openShortcutList = useCallback(() => {
    setNotificationsOpen(false);
    setRoute({ view: 'profile', tab: 'preferences' });
    setFocusShortcutList(true);
  }, []);
  useWorkspaceShortcut('openShortcuts', canNavigateByShortcut, openShortcutList);
  // Pin uses the focused row's own Pin button, so the same permission and storage checks apply.
  useWorkspaceShortcut('togglePin', stage === 'workspace' && orgLifecycle !== 'restricted', () => {
    const row = document.activeElement instanceof HTMLElement ? document.activeElement.closest('.cw-pinnable-row') : null;
    row?.querySelector<HTMLButtonElement>('.cw-pin-btn:not(:disabled)')?.click();
  });
  useEffect(() => {
    if (stage !== 'workspace') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      const mac = /Mac/.test(navigator.platform);
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing = Boolean(target && (target.isContentEditable || target.matches('input, textarea, select, [role="textbox"], [role="combobox"]')));
      const overlayOpen = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')).some((el) => el.getClientRects().length > 0 && !el.closest('[class*="-leave"]'));
      // Ctrl/Cmd+K: AI & Search. Works while typing elsewhere too, as search shortcuts do in most apps.
      if ((mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k' && !overlayOpen) {
        if (invokeWorkspaceShortcut('focusSearch')) event.preventDefault();
        return;
      }
      if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey && !typing && !overlayOpen) {
        event.preventDefault();
        openShortcutList();
        return;
      }
      // Back and Forward. Browsers already do this on the web, so only the desktop app handles it here.
      if (desktopBridge && !typing) {
        const back = mac ? event.metaKey && event.key === '[' : event.altKey && !event.ctrlKey && event.key === 'ArrowLeft';
        const forward = mac ? event.metaKey && event.key === ']' : event.altKey && !event.ctrlKey && event.key === 'ArrowRight';
        if (back || forward) {
          event.preventDefault();
          if (back) window.history.back(); else window.history.forward();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, desktopBridge, openShortcutList]);
  useWorkspaceShortcut('focusSearch', stage === 'workspace' && !isOffline, () => {
    const find = () => document.querySelector<HTMLElement>('[data-testid^="ask-search-composer-"] textarea');
    if (find()) return find()!.focus();
    // The panel is closed on this page, so open it and then place the cursor.
    setCompanionMode(lastCompanionWidthRef.current);
    requestAnimationFrame(() => requestAnimationFrame(() => find()?.focus()));
  });

  const [pendingCapture, setPendingCapture] = useState<{ command: WorkspaceShortcut; destination: WorkspaceRoute } | null>(null);
  const canStartCapture = canNavigateByShortcut && !askOpen && orgLifecycle !== 'restricted';
  const startCapture = (command: WorkspaceShortcut, destination: WorkspaceRoute) => {
    setPendingCapture({ command, destination });
    navigateByShortcut(destination);
  };
  const captureProjectRoute = route.view === 'project' ? route : null;
  const captureProject = captureProjectRoute && projects.find((project) => project.id === captureProjectRoute.projectId);
  const canCaptureInProject = stage === 'workspace' && orgLifecycle === 'active' &&
    !askOpen && !notificationsOpen && !newProjectOpen && Boolean(captureProject &&
      (captureProject.lifecycle ?? 'active') === 'active' &&
      (captureProject.effectiveAccess === 'edit' || captureProject.effectiveAccess === 'full'));
  const captureDestination = (
    projectDestination: ProjectDestination,
    personalDestination: MyWorkSection
  ): WorkspaceRoute => captureProjectRoute && canCaptureInProject
    ? { ...captureProjectRoute, dashboardOpen: false, destination: projectDestination }
    : { view: 'my_work', section: personalDestination };
  useWorkspaceShortcut('createTask', canStartCapture || canCaptureInProject, () =>
    startCapture('createTask', captureDestination('project_tasks', 'tasks')), true);
  useWorkspaceShortcut('createMeeting', (canStartCapture || canCaptureInProject) && !isOffline, () =>
    startCapture('createMeeting', captureDestination('project_meetings', 'meetings')), true);
  useWorkspaceShortcut('createEvent', (canStartCapture || canCaptureInProject) && !isOffline, () =>
    startCapture('createEvent', captureDestination('project_schedule', 'schedule')), true);
  useWorkspaceShortcut('createReminder', (canStartCapture || canCaptureInProject) && !isOffline, () =>
    startCapture('createReminder', captureDestination('project_schedule', 'schedule')), true);
  useWorkspaceShortcut('createNote', canCaptureInProject && !isOffline, () => {
    if (captureProjectRoute) startCapture('createNote', { ...captureProjectRoute, dashboardOpen: false, destination: 'overview' });
  }, true);
  useWorkspaceShortcut('createProject', canStartCapture, () => startCapture('createProject', { view: 'projects_browser' }), true);
  useWorkspaceShortcut('createBoard', canStartCapture && !isOffline, () => startCapture('createBoard', { view: 'my_work', section: 'boards' }), true);
  useEffect(() => {
    if (!pendingCapture) return;
    setPendingCapture(null);
    if (stage === 'workspace' && route === pendingCapture.destination && orgLifecycle !== 'restricted') {
      invokeWorkspaceShortcut(pendingCapture.command);
    }
  }, [pendingCapture, route, stage, orgLifecycle]);

  const [savedDrafts, setSavedDrafts] = useState<BrowserDraftRecord[]>([]);
  const [syncConflicts, setSyncConflicts] = useState<BrowserConflictRecord[]>([]);
  const [quarantinedItems, setQuarantinedItems] = useState<BrowserQuarantineRecord[]>([]);
  const [persistenceDiag, setPersistenceDiag] = useState<BrowserPersistenceDiagnostics | null>(null);
  const [quarantineError, setQuarantineError] = useState<string | null>(null);

  // Phase 08 Overview, About & Project Notes state
  const [overviewCategoriesByProj, setOverviewCategoriesByProj] = useState<
    Record<string, OverviewNoteCategoryItem[]>
  >({});
  const [overviewTrashedNotesByProj, setOverviewTrashedNotesByProj] = useState<
    Record<string, OverviewNoteItem[]>
  >({});
  const [overviewAttachmentsByNote, setOverviewAttachmentsByNote] = useState<
    Record<string, OverviewNoteAttachmentItem[]>
  >({});
  const [overviewDocsPreviewByProj, setOverviewDocsPreviewByProj] = useState<
    Record<string, OverviewDocumentPreviewItem[]>
  >({});
  const [overviewAllDocsByProj, setOverviewAllDocsByProj] = useState<
    Record<string, OverviewDocumentPreviewItem[]>
  >({});
  const [projectDocumentsEntriesByProj, setProjectDocumentsEntriesByProj] = useState<
    Record<string, ProjectDocumentEntry[]>
  >({});
  const [projectDocumentsConnsByProj, setProjectDocumentsConnsByProj] = useState<
    Record<string, ProjectDocumentsConnectionItem[]>
  >({});
  const [projectDocumentsPrefs, setProjectDocumentsPrefs] =
    useState<ProjectDocumentsViewPreferences>(DEFAULT_PROJECT_DOCUMENTS_PREFERENCES);

  // Phase 10 Organisation Library & Project Library state (independent preferences!)
  const [orgLibraryEntries, setOrgLibraryEntries] = useState<LibraryEntry[]>([]);
  const [orgLibraryConnections, setOrgLibraryConnections] = useState<LibraryConnectionSummary[]>([]);
  const [orgLibraryPrefs, setOrgLibraryPrefs] = useState<LibraryViewPreferences>(
    DEFAULT_LIBRARY_VIEW_PREFERENCES
  );
  const [projectLibraryEntriesByProj, setProjectLibraryEntriesByProj] = useState<
    Record<string, LibraryEntry[]>
  >({});
  const [projectLibraryConnsByProj, setProjectLibraryConnsByProj] = useState<
    Record<string, LibraryConnectionSummary[]>
  >({});
  const [projectLibraryPrefs, setProjectLibraryPrefs] = useState<LibraryViewPreferences>(
    DEFAULT_LIBRARY_VIEW_PREFERENCES
  );

  // Phase 11 Organisation Contacts & Project Contacts state
  const [contactPeople, setContactPeople] = useState<PersonContactSummary[]>([]);
  const [archivedContactPeople, setArchivedContactPeople] = useState<PersonContactSummary[]>([]);
  const [contactCompanies, setContactCompanies] = useState<CompanyContactSummary[]>([]);
  const [archivedContactCompanies, setArchivedContactCompanies] = useState<CompanyContactSummary[]>([]);
  const [selectedPersonDetails, setSelectedPersonDetails] = useState<PersonDetailsData | null>(null);
  const [selectedCompanyDetails, setSelectedCompanyDetails] = useState<CompanyDetailsData | null>(null);
  const [projectContactsByProj, setProjectContactsByProj] = useState<
    Record<string, { people: ProjectContactItem[]; companies: ProjectContactItem[]; roleSuggestions: string[] }>
  >({});
  // A Task to open after navigation, from a link, notification or search result.
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  /** A Meeting to open as soon as Meetings is shown. */
  const openMeetingOnArrival = React.useRef<string | null>(null);
  const [taskDrillDown, setTaskDrillDown] = useState<{ metric?: string; assigneeId?: string } | null>(null);
  const [boardRecord, setBoardRecord] = useState<BoardRecord | null>(null);
  const addScheduleItemToBoard = (item: ScheduleItemSummary) => setBoardRecord({ targetKind: item.itemKind === 'meeting' ? 'meeting' : 'schedule_event', targetId: item.id, label: item.title, projectId: item.projectId });
  const clearOpenTask = useCallback(() => setOpenTaskId(null), []);
  const taskStore = useMemo(() => createTaskLocalStore(desktopBridge), [desktopBridge]);
  const [overviewAttachDefaultByProj, setOverviewAttachDefaultByProj] = useState<
    Record<string, OverviewAttachmentDefaultDestination | null>
  >({});
  // Phase 13 Schedule & Calendar state
  const [scheduleItems, setScheduleItems] = useState<ScheduleItemSummary[]>([]);
  const [schedulePrefs, setSchedulePrefs] = useState<ScheduleViewPreferences>(
    DEFAULT_SCHEDULE_VIEW_PREFERENCES
  );
  const [scheduleOrientation, setScheduleOrientation] = useState<string>('');
  const [scheduleReminders, setScheduleReminders] = useState<{
    overdue: ReminderOccurrenceView[];
    upcoming: ReminderOccurrenceView[];
    past: ReminderOccurrenceView[];
  }>({ overdue: [], upcoming: [], past: [] });
  const [scheduleMembers, setScheduleMembers] = useState<
    Array<{ membershipId: string; displayName: string }>
  >([]);
  const [scheduleTeams, setScheduleTeams] = useState<Array<{ teamId: string; name: string }>>([]);
  // Phase 14 Meetings state
  const [meetingsUpcoming, setMeetingsUpcoming] = useState<ScheduleItemSummary[]>([]);
  const [meetingsPast, setMeetingsPast] = useState<ScheduleItemSummary[]>([]);
  const [meetingsOrientation, setMeetingsOrientation] = useState<string>('');
  const [activeMeetingWorkspace, setActiveMeetingWorkspace] =
    useState<MeetingWorkspaceData | null>(null);
  // Phase 16 Personal Boards state
  const [_personalBoards, setPersonalBoards] = useState<BoardSummaryItem[]>([]);
  const [_activeBoardDetails, setActiveBoardDetails] = useState<BoardDetailsPayload | null>(null);
  const [projectDashboardData, setProjectDashboardData] = useState<ProjectDashboardPayload | null>(null);
  const [projectDashboardError, setProjectDashboardError] = useState<string | null>(null);
  const [orgBillingStatus, setOrgBillingStatus] = useState<BillingStatusViewModel | null>(null);
  const [exportTarget, setExportTarget] = useState<ExportTarget | null>(null);

  useEffect(() => {
    if (stage !== 'workspace' || route.view !== 'project' || !route.dashboardOpen) return;
    let cancelled = false;
    setProjectDashboardError(null);
    void webApiClient
      .getProjectDashboard(route.projectId)
      .then((res) => {
        if (!cancelled) setProjectDashboardData(res as unknown as ProjectDashboardPayload);
      })
      .catch(() => {
        // UX §21.12: never substitute fabricated metrics for a failed load.
        if (!cancelled) setProjectDashboardError('Dashboard could not be loaded. Check your connection and reopen the Dashboard.');
      });
    return () => {
      cancelled = true;
    };
  }, [stage, route]);

  const [overviewStorageDestinations, setOverviewStorageDestinations] = useState<
    OverviewStorageDestinationOption[]
  >([]);
  const [overviewLinkableFiles, setOverviewLinkableFiles] = useState<OverviewLinkableFileOption[]>([]);
  const [notesViewPreferences, setNotesViewPreferences] = useState<NotesViewPreferences>(
    DEFAULT_NOTES_VIEW_PREFERENCES
  );
  const [aboutSaveStatus, setAboutSaveStatus] = useState<SaveSyncStatus>('idle');
  const [aboutStatusMessage, setAboutStatusMessage] = useState<string | null>(null);
  const [noteSaveStatus, setNoteSaveStatus] = useState<SaveSyncStatus>('idle');
  const [noteStatusMessage, setNoteStatusMessage] = useState<string | null>(null);
  const [untitledNoteDraft, setUntitledNoteDraft] = useState<OverviewUntitledDraft | null>(null);

  useEffect(() => {
    if (stage !== 'workspace' || role !== 'owner' || isOffline) return;
    let cancelled = false;
    void fetch('/v1/billing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BillingStatusViewModel | null) => {
        if (cancelled || !data) return;
        setOrgBillingStatus(data);
        if (data.entitlementVerifiedThrough !== undefined) {
          setOwnerEntitlementExpiresAt(data.entitlementVerifiedThrough);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [stage, role, isOffline, orgId]);

  useEffect(() => {
    if (!accountIdState) return;
    try {
      const acctSaved = localStorage.getItem(`cwos-appearance-preference:${accountIdState}`);
      if (acctSaved === 'light' || acctSaved === 'dark' || acctSaved === 'system') {
        setAppearance(acctSaved);
      }
    } catch {
      // Optional preference
    }
  }, [accountIdState]);

  useEffect(() => {
    applyAppearanceTheme(appearance);
    try {
      localStorage.setItem('cwos-appearance-preference', appearance);
      if (accountIdState) {
        localStorage.setItem(`cwos-appearance-preference:${accountIdState}`, appearance);
      }
    } catch {
      // Optional preference
    }

    if (appearance !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => applyAppearanceTheme('system');
    mq.addEventListener('change', onSystemChange);
    return () => mq.removeEventListener('change', onSystemChange);
  }, [appearance, accountIdState]);

  const conversationsReady = Boolean(accountIdState && orgId && stage === 'workspace');
  const conversations = useSavedConversations({ ready: conversationsReady, isOffline, threadsByScope, setThreadsByScope });

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    void probeBrowserPersistenceDiagnostics().then(setPersistenceDiag);
  }, []);

  const hydrateFromBrowserStore = useCallback(async () => {
    try {
      const state = await listBrowserDrafts();
      setSavedDrafts(state.records.filter((r) => r.recordKind !== 'project'));
      setSyncConflicts(state.conflicts);
      setQuarantinedItems(state.quarantine);
      if (state.metadata) {
        setSections(state.metadata.sections);
        setSubsections(state.metadata.subsections);
      }
      const cachedProjects: LocalProject[] = state.records
        .filter((r) => r.recordKind === 'project' && r.lifecycle !== 'trashed')
        .map((r) => ({
          id: r.id,
          name: r.title,
          sectionId: r.sectionId ?? null,
          subsectionId: r.subsectionId ?? null,
          thumbnailUrl: r.thumbnailUrl ?? null,
          lifecycle: r.lifecycle ?? 'active',
          trashedAt: r.trashedAt ?? null,
          rowRevision: r.rowRevision,
          personallyInvolved: r.personallyInvolved || r.isProvisionalCreator,
          effectiveAccess: r.effectiveAccess ?? 'full',
          syncState: r.syncState
        }));
      if (state.metadata || cachedProjects.length > 0) {
        setProjects((prev) => {
          const byId = new Map<string, LocalProject>(
            state.metadata && isOffline ? [] : prev.map((p) => [p.id, p])
          );
          for (const cp of cachedProjects) {
            if (!byId.has(cp.id) || cp.syncState !== 'server_accepted') {
              byId.set(cp.id, cp);
            }
          }
          return Array.from(byId.values());
        });
      }
    } catch {
      // Browser scope not established or IndexedDB unavailable
    }
  }, [isOffline]);

  const syncWorkspaceState = useCallback(async () => {
    if (desktopBridge) {
      if (!isOffline) {
        await desktopBridge.syncNow().catch(() => undefined);
      }
      await desktopBridge
        .listLocalHierarchy()
        .then((h) => {
          setSections(h.sections);
          setSubsections(h.subsections);
        })
        .catch(() => undefined);
      await desktopBridge
        .listLocalRecords()
        .then((recs) => {
          const localProjects: LocalProject[] = recs
            .filter((r) => r.recordKind === 'project' && r.lifecycle !== 'trashed')
            .map((r) => ({
              id: r.recordId,
              name: r.title,
              sectionId: r.sectionId ?? null,
              subsectionId: r.subsectionId ?? null,
              thumbnailUrl: r.thumbnailUrl ?? null,
              lifecycle: r.lifecycle ?? 'active',
              rowRevision: r.rowRevision,
              personallyInvolved: r.personallyInvolved ?? r.syncState !== 'server_accepted',
              effectiveAccess: r.effectiveAccess ?? 'full',
              syncState: r.syncState
            }));
          if (localProjects.length > 0 || isOffline) {
            setProjects(localProjects);
          }
        })
        .catch(() => undefined);
      await desktopBridge
        .getQuarantinedWorkSummary()
        .then((q) => {
          setQuarantinedItems(
            q.items.map((item) => ({
              opId: item.opId,
              accountId: '',
              orgId: '',
              recordKind: item.recordKind,
              recordId: item.recordId,
              reason: item.reason,
              quarantinedAt: item.quarantinedAt
            }))
          );
        })
        .catch(() => undefined);
      return;
    }

    try {
      // A save queued behind an unanswered one goes out in the next round, once it is rebased.
      for (let round = 0; !isOffline && round < 3; round++) {
        const claimed = await claimBrowserPendingOps();
        if (claimed.length === 0) break;
        let settled = false;
        try {
          // The server keeps its idempotency ledger per device, so each device's operations go under its own id.
          for (const deviceId of new Set(claimed.map((e) => e.deviceId))) {
            const pushResp = await webApiClient.syncPush({
              deviceId,
              orgId: claimed[0]!.orgId,
              operations: claimed.filter((e) => e.deviceId === deviceId)
            });
            await applyBrowserSyncPushResults({ results: pushResp.results });
            settled ||= pushResp.results.some((r) => r.status !== 'retryable_failure');
          }
        } finally {
          releaseBrowserClaimedOps(claimed.map((e) => e.opId));
        }
        if (!settled) break;
      }

      if (!isOffline) {
        const snap = await webApiClient.syncBootstrap();
        await applyBrowserBootstrapSnapshot(snap);
        setSections(
          (snap.sections ?? []).map((s) => ({
            id: s.id,
            name: s.name,
            sortOrder: s.sortOrder,
            rowRevision: s.rowRevision
          }))
        );
        setSubsections(
          (snap.subsections ?? []).map((s) => ({
            id: s.id,
            sectionId: s.sectionId,
            name: s.name,
            sortOrder: s.sortOrder,
            rowRevision: s.rowRevision
          }))
        );
        setProjects(
          snap.projects.map((p) => ({
            id: p.id,
            name: p.name,
            sectionId: p.sectionId ?? null,
            subsectionId: p.subsectionId ?? null,
            thumbnailUrl: p.thumbnailUrl ?? null,
            lifecycle: p.lifecycle,
            trashedAt: p.trashedAt ?? null,
            aboutContent: p.aboutContent,
            aboutRevision: p.aboutRevision,
            hierarchyRevision: p.hierarchyRevision,
            rowRevision: p.rowRevision,
            personallyInvolved: p.personallyInvolved,
            effectiveAccess: p.effectiveAccess,
            syncState: 'server_accepted'
          }))
        );
      }
    } catch {
      // Offline or transient network error; preserve local IndexedDB state intact
    }

    await hydrateFromBrowserStore();
  }, [desktopBridge, hydrateFromBrowserStore, isOffline]);

  const archiveProjectWithUndo = async (projectId: string) => {
    const name = projects.find((p) => p.id === projectId)?.name ?? 'Project';
    const key = `archived-${projectId}`;
    try {
      await webApiClient.archiveProject(projectId);
      message.open({
        key,
        type: 'success',
        duration: 10,
        content: (
          <span>
            {name} archived.{' '}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                message.destroy(key);
                webApiClient
                  .restoreProject(projectId)
                  .then(() => syncWorkspaceState())
                  .catch((err: unknown) => {
                    void message.error(`${name} is still archived. ${err instanceof Error ? err.message : 'Try again from Projects, Archived.'}`);
                  });
              }}
            >
              Undo
            </Button>
          </span>
        )
      });
    } catch (err) {
      void message.error(`${name} was not archived. ${err instanceof Error ? err.message : 'Try again.'}`);
      return;
    }
    await syncWorkspaceState();
  };

  const refreshProjectTeam = useCallback(
    async (projectId: string) => {
      if (isOffline) return;
      setProjectTeamLoading(true);
      setProjectTeamError(null);
      try {
        const res = await webApiClient.getProjectTeam(projectId);
        setProjectTeamData(res);
      } catch (err) {
        if (err instanceof ApiClientError && [403, 404].includes(err.statusCode)) {
          setProjects((prev) => prev.filter((p) => p.id !== projectId || p.syncState === 'pending_local'));
          setProjectTeamData(null);
        } else {
          setProjectTeamError(err instanceof Error ? err.message : 'Unable to load Project Team');
        }
      } finally {
        setProjectTeamLoading(false);
      }
    },
    [isOffline]
  );

  useEffect(() => {
    if (route.view !== 'projects_browser' && projectsLifecycleFilter !== 'active') {
      setProjectsLifecycleFilter('active');
    }
    setProjectActionError(null);
  }, [route.view, projectsLifecycleFilter]);

  useEffect(() => {
    if (!accountIdState || !orgId || stage !== 'workspace') return;
    const prefKey = `cwos_ws_prefs_v1:${accountIdState}:${orgId}`;
    try {
      const saved = localStorage.getItem(prefKey);
      if (saved) {
        setWorkSpacePreferences(JSON.parse(saved) as WorkSpaceViewPreferences);
      }
    } catch {
      // Ignore storage error
    }
    if (!isOffline) {
      void webApiClient
        .getWorkSpacePreferences()
        .then((remote) => {
          setWorkSpacePreferences((prev) => ({
            ...prev,
            ...remote
          }));
        })
        .catch(() => undefined);
      void refreshQuickAccessPins();
    }
  }, [accountIdState, orgId, stage, isOffline, refreshQuickAccessPins]);

  const handleUpdateWorkSpacePreferences = useCallback(
    (next: WorkSpaceViewPreferences) => {
      setWorkSpacePreferences(next);
      if (accountIdState && orgId) {
        try {
          localStorage.setItem(`cwos_ws_prefs_v1:${accountIdState}:${orgId}`, JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
      }
      if (!isOffline) {
        void webApiClient.saveWorkSpacePreferences(next).catch(() => undefined);
      }
    },
    [accountIdState, orgId, isOffline]
  );

  const refreshProjectWorkSpace = useCallback(
    async (projectId: string, incHidden = workSpaceIncludeHidden) => {
      setWorkSpaceLoading(true);
      setWorkSpaceActionError(null);
      try {
        if (desktopBridge) {
          const [entryRes, connRes, remoteRes] = await Promise.all([
            desktopBridge.listSourceEntries({
              contextId: projectId,
              sectionScope: 'work_space',
              includeHidden: incHidden
            }),
            desktopBridge.listSourceConnections({
              contextId: projectId,
              sectionScope: 'work_space'
            }),
            !isOffline
              ? webApiClient.getProjectWorkSpace(projectId, incHidden).catch(() => null)
              : Promise.resolve(null)
          ]);
          const pinnedIds = new Set(
            userPins
              .filter(
                (p) =>
                  p.targetKind === 'source_inclusion' ||
                  p.targetKind === 'work_space_file' ||
                  p.targetKind === 'work_space_folder'
              )
              .map((p) => p.targetId)
          );
          const stageAliases = new Map(Object.entries(remoteRes?.stageAliases ?? {}));
          const mappedEntries: WorkSpaceEntryItem[] = entryRes.entries.map((e) => {
            const rel = e.relativePath.replace(/\\/g, '/');
            const parentRel =
              e.parentRelativePath ?? (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '');
            return {
              inclusionId: e.primaryInclusionId,
              sourceIdentityId: e.sourceIdentityId,
              overlappingInclusionIds: e.overlappingInclusionIds,
              connectionId: e.connectionId,
              connectionDisplayName: e.connectionRootName ?? 'Storage Root',
              providerKind: 'local_fs',
              relativePath: rel,
              parentRelativePath: parentRel,
              isDirectory: e.isDirectory,
              isFolderRoot: e.isFolderRoot ?? false,
              displayName: e.displayName,
              availability: e.availability,
              hiddenFromSection: e.hiddenFromSection,
              detectedApplication: e.detectedApplication ?? 'Other File',
              description: e.description ?? null,
              stage: e.stage ? stageAliases.get(e.stage) ?? e.stage : null,
              progress: e.progress ?? null,
              referenceNumber: e.referenceNumber ?? null,
              rowRevision: e.rowRevision ?? 1,
              fieldRevisions: e.fieldRevisions ?? {
                description: 1,
                stage: 1,
                progress: 1,
                referenceNumber: 1
              },
              lastModifiedAt: e.lastModifiedAt ?? null,
              storageLocationLabel: e.storageLocationLabel ?? null,
              pinned: pinnedIds.has(e.primaryInclusionId)
            };
          });
          setWorkSpaceEntries(mappedEntries);
          setWorkSpaceConnections(
            connRes.connections.map((c) => ({
              connectionId: c.connectionId,
              providerKind: c.providerKind,
              displayName: c.displayName,
              state: c.state,
              entryCount: c.entryCount,
              isFolderRoot: c.isFolderRoot,
              disconnectedAt: null,
              diagnosticMessage: c.diagnosticMessage
            }))
          );
          if (remoteRes) {
            setWorkSpaceApprovedStages(remoteRes.approvedStages);
          }
          setFolderElsewhere(
            connRes.connections.length > 0
              ? null
              : (remoteRes?.connections.find((c) => (c.providerKind === 'local_fs' || c.providerKind === 'nas_smb') && c.isFolderRoot && !c.disconnectedAt)?.displayName ?? null)
          );
          setWorkSpaceDashboardSummary(
            computeProjectWorkSpaceDashboardSummary(
              mappedEntries
                .filter((e) => !e.isDirectory)
                .map((e) => ({
                  stage: e.stage,
                  progress: e.progress,
                  hiddenFromSection: e.hiddenFromSection
                }))
            )
          );
          return;
        }

        if (!isOffline) {
          const remote = await webApiClient.getProjectWorkSpace(projectId, incHidden);
          const draftMap = new Map(
            savedDrafts
              .filter((d) => d.recordKind === 'section_file_context' && d.projectId === projectId)
              .map((d) => [d.id, d])
          );
          const mapped: WorkSpaceEntryItem[] = remote.entries.map((e) => {
            const pendingDraft = draftMap.get(e.primaryInclusionId);
            return {
              inclusionId: e.primaryInclusionId,
              sourceIdentityId: e.physicalIdentityId,
              overlappingInclusionIds: e.overlappingInclusionIds,
              connectionId: e.connectionId,
              connectionDisplayName: e.connectionDisplayName,
              providerKind: e.providerKind,
              relativePath: e.relativePath,
              parentRelativePath: e.parentRelativePath,
              isDirectory: e.isDirectory,
              isFolderRoot: e.isFolderRoot,
              displayName: e.displayName,
              availability: e.availability,
              hiddenFromSection: e.hiddenFromSection,
              detectedApplication: e.detectedApplication,
              description: pendingDraft ? pendingDraft.content : (e.contextMetadata?.description ?? null),
              stage: pendingDraft?.stage !== undefined ? pendingDraft.stage : (e.contextMetadata?.stage ?? null),
              progress:
                pendingDraft?.progress !== undefined
                  ? pendingDraft.progress
                  : (e.contextMetadata?.progress ?? null),
              referenceNumber:
                pendingDraft?.referenceNumber !== undefined
                  ? pendingDraft.referenceNumber
                  : (e.contextMetadata?.referenceNumber ?? null),
              rowRevision: e.contextMetadata?.rowRevision ?? 1,
              fieldRevisions: e.contextMetadata?.fieldRevisions ?? {
                description: 1,
                stage: 1,
                progress: 1,
                referenceNumber: 1
              },
              lastModifiedAt: e.lastModifiedAt,
              storageLocationLabel: e.storageLocationLabel,
              pinned: e.pinned,
              syncState: pendingDraft?.syncState ?? 'server_accepted'
            };
          });
          setWorkSpaceEntries(mapped);
          setWorkSpaceConnections(remote.connections);
          setWorkSpaceApprovedStages(remote.approvedStages);
          setWorkSpaceDashboardSummary(
            computeProjectWorkSpaceDashboardSummary(
              mapped
                .filter((e) => !e.isDirectory)
                .map((e) => ({
                  stage: e.stage,
                  progress: e.progress,
                  hiddenFromSection: e.hiddenFromSection
                }))
            )
          );
        }
      } catch (err) {
        setWorkSpaceActionError(err instanceof Error ? err.message : 'Unable to load Work Space');
      } finally {
        setWorkSpaceLoading(false);
      }
    },
    [desktopBridge, isOffline, workSpaceIncludeHidden, savedDrafts, userPins]
  );

  useEffect(() => {
    if (stage !== 'workspace' || route.view !== 'project') {
      setProjectTeamData(null);
      setProjectTeamError(null);
      setWorkSpaceEntries([]);
      setWorkSpaceConnections([]);
      setTemporaryDashboardFilter(null);
      return;
    }
    if (!isOffline) {
      void webApiClient.getProject(route.projectId).catch((err) => {
        if (err instanceof ApiClientError && [403, 404].includes(err.statusCode)) {
          // A locally saved Project the server has not accepted yet is expected to 404; keep it (local-first).
          setProjects((prev) => prev.filter((p) => p.id !== route.projectId || p.syncState === 'pending_local'));
        }
      });
    }
    if (route.destination === 'team') {
      void refreshProjectTeam(route.projectId);
    } else if (route.destination === 'work_space' || route.dashboardOpen) {
      void refreshProjectWorkSpace(route.projectId);
    }
  }, [stage, route, isOffline, refreshProjectTeam, refreshProjectWorkSpace]);

  // Files change outside Creative Work OS, so the folder is read again when Work Space opens and when the person returns to the window.
  const openWorkSpaceId = stage === 'workspace' && route.view === 'project' && route.destination === 'work_space' && !route.dashboardOpen ? route.projectId : null;
  const refreshWorkSpaceRef = useRef(refreshProjectWorkSpace);
  refreshWorkSpaceRef.current = refreshProjectWorkSpace;
  useEffect(() => {
    if (!desktopBridge || !openWorkSpaceId) return;
    let current = true, reading = false;
    const readAgain = async () => {
      if (reading) return;
      reading = true;
      try {
        const { connections } = await desktopBridge.listSourceConnections({ contextId: openWorkSpaceId, sectionScope: 'work_space' });
        const folders = connections.filter((c) => c.isFolderRoot && c.state !== 'disconnected');
        await Promise.all(folders.map((c) => desktopBridge.observeSource({ connectionId: c.connectionId }).catch(() => undefined)));
        if (current && folders.length) await refreshWorkSpaceRef.current(openWorkSpaceId);
      } catch {
        // The list already on screen stays.
      } finally {
        reading = false;
      }
    };
    const onFocus = () => void readAgain();
    onFocus();
    window.addEventListener('focus', onFocus);
    return () => { current = false; window.removeEventListener('focus', onFocus); };
  }, [desktopBridge, openWorkSpaceId]);

  useEffect(() => {
    // The desktop app keeps its own copy, so it can list Projects without a connection.
    if (stage === 'workspace' && orgId && (desktopBridge || !isOffline)) {
      void syncWorkspaceState();
    }
  }, [desktopBridge, isOffline, orgId, stage, syncWorkspaceState]);

  const routeToAuthorizedWorkspace = useCallback(
    (data: PostAuthBootstrapResponse, deepLinkOverride?: string | null) => {
      const m = data.activeMembership;
      if (m) {
        knownAuthority.current = [m.membershipId, m.activationGeneration, m.role, m.authorizationEpoch].join('/');
        setOrgId(m.orgId);
        setOrgName(m.orgName);
        setOrgLogoUrl(m.orgLogoUrl ?? null);
        setOwnerEntitlementExpiresAt(m.role === 'owner' ? (m.entitlementVerifiedThrough ?? null) : null);
        setOwnerTrialEndsAt(m.role === 'owner' ? (m.trialEndsAt ?? null) : null);
        setMembershipId(m.membershipId);
        setOrgLifecycle(m.orgLifecycle);
        setRole(m.role);
        setIsPrimaryOwner(m.isPrimaryOwner);
        const deviceId = getBrowserDeviceId();
        // Only after an authenticated active membership resolves may this tab read its scoped cache.
        setBrowserOfflineScope(
          {
            accountId: data.account.accountId,
            orgId: m.orgId,
            activationGeneration: m.activationGeneration
          },
          deviceId
        );
        saveOfflineSessionHint({
          accountId: data.account.accountId,
          orgId: m.orgId,
          orgName: m.orgName,
          orgLogoUrl: m.orgLogoUrl ?? null,
          membershipId: m.membershipId,
          role: m.role,
          isPrimaryOwner: m.isPrimaryOwner,
          orgLifecycle: m.orgLifecycle,
          activationGeneration: m.activationGeneration,
          canonicalEmail: data.account.canonicalEmail,
          displayName: data.account.displayName ?? '',
          providerIdentity: data.account.providerIdentity ?? null,
          leaseExpiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
        });
        void hydrateFromBrowserStore();
      } else {
        setSavedDrafts([]);
        setSyncConflicts([]);
        setQuarantinedItems([]);
      }
      setAccountIdState(data.account.accountId);
      setUserEmail(data.account.canonicalEmail);
      setProfileName(data.account.displayName ?? '');
      setProfileProviderIdentity(data.account.providerIdentity ?? null);

      void webApiClient
        .getMyProfile()
        .then((prof) => {
          setMyProfile(prof);
          setProfileName(prof.displayName);
          setProfileDesignation(prof.designation ?? '');
          setProfilePhone(prof.phone ?? '');
        })
        .catch(() => undefined);

      const targetPath = deepLinkOverride ?? data.sanitizedDeepLink;
      if (data.nextDestination === 'deep_link_authorized' && targetPath) {
        const projId = extractProjectIdFromDeepLink(targetPath);
        if (projId) {
          const subMatch = /^\/projects\/[^/]+\/([^/?#]+)/i.exec(targetPath)?.[1]?.toLowerCase();
          const destination: ProjectDestination =
            subMatch === 'overview' || subMatch === 'dashboard'
              ? 'overview'
              : subMatch === 'tasks' || subMatch === 'project_tasks' || subMatch === 'project-tasks'
                ? 'project_tasks'
                : subMatch === 'schedule' || subMatch === 'project_schedule' || subMatch === 'project-schedule'
                  ? 'project_schedule'
                  : subMatch === 'meetings' || subMatch === 'project_meetings' || subMatch === 'project-meetings'
                    ? 'project_meetings'
                    : subMatch === 'library' || subMatch === 'project_library' || subMatch === 'project-library'
                      ? 'project_library'
                      : subMatch === 'team'
                        ? 'team'
                        : subMatch === 'contacts'
                          ? 'contacts'
                          : 'work_space';
          setRoute({
            view: 'project',
            origin: 'projects',
            projectId: projId,
            destination,
            dashboardOpen: false
          });
        } else if (targetPath.startsWith('/projects')) {
          setRoute({ view: 'projects_browser' });
        } else if (targetPath.startsWith('/my-work') || targetPath === '/pinned') {
          const sectionMatch = /^\/my-work\/(my_projects|boards|tasks|schedule|meetings)/i.exec(targetPath);
          setOpenTaskId(/^\/my-work\/tasks\/([0-9a-f-]{36})$/i.exec(targetPath)?.[1] ?? null);
          openMeetingOnArrival.current = /^\/my-work\/meetings\/([0-9a-f-]{36})$/i.exec(targetPath)?.[1] ?? null;
          setRoute({
            view: 'my_work',
            section: (sectionMatch?.[1]?.toLowerCase() as MyWorkSection) ?? 'my_projects'
          });
        } else if (targetPath.startsWith('/chat')) {
          setRoute({ view: 'chat', ...parseChatLink(targetPath) });
        } else if (targetPath.startsWith('/library')) {
          setRoute({ view: 'library' });
        } else if (targetPath.startsWith('/people')) {
          setRoute({ view: 'people' });
        } else if (targetPath.startsWith('/contacts')) {
          setRoute({ view: 'contacts' });
        } else if (targetPath.startsWith('/org-settings')) {
          const settingsTab = /^\/org-settings\/(billing|subscription-and-billing)(?:[/?]|$)/.test(targetPath)
            ? 'billing'
            : /^\/org-settings\/connections(?:[/?]|$)/.test(targetPath)
              ? 'connections'
              : /^\/org-settings\/management(?:[/?]|$)/.test(targetPath) && m?.role === 'owner'
                ? 'management'
                : 'general';
          setRoute({ view: 'org_settings', tab: settingsTab });
        } else if (targetPath.startsWith('/profile')) {
          const tabMatch = /^\/profile\/(info|security|preferences)/i.exec(targetPath);
          setRoute({
            view: 'profile',
            tab: (tabMatch?.[1]?.toLowerCase() as 'info' | 'security' | 'preferences') ?? 'info'
          });
        } else if (targetPath.startsWith('/notifications')) {
          setRoute({ view: 'notifications' });
        } else if (targetPath.startsWith('/help')) {
          setRoute({ view: 'help' });
        } else {
          setRoute({ view: 'home' });
        }
        setStage('workspace');
        return;
      }

      setRoute({ view: 'home' });
      setStage('workspace');
    },
    [hydrateFromBrowserStore]
  );

  const applyBootstrap = useCallback(
    async (data: PostAuthBootstrapResponse, inviteOverride?: string | null) => {
      setBootstrap(data);
      setAccountIdState(data.account.accountId);
      setUserEmail(data.account.canonicalEmail);
      setProfileName(data.account.displayName ?? '');
      setProfileProviderIdentity(data.account.providerIdentity ?? null);

      if (data.nextDestination === 'terms_required') {
        // Going offline must not open the workspace around the terms. Saved work stays on the device.
        clearOfflineSessionHint();
        setStage('terms_required');
        return;
      }

      if (data.nextDestination === 'verification_required') {
        setStage('verification_required');
        return;
      }

      const effectiveInvite = inviteOverride === undefined ? pendingInviteToken : inviteOverride;
      if (effectiveInvite) {
        try {
          const lookup = await webApiClient.lookupInvitation(effectiveInvite);
          setInvitationLookup(lookup);
          setStage('invitation');
          return;
        } catch {
          setInvitationLookup({
            status: 'unavailable',
            message: 'Unable to check invitation availability right now.'
          });
          setStage('invitation');
          return;
        }
      }
      if (!data.activeMembership || !['active', 'restricted'].includes(data.activeMembership.orgLifecycle)) clearOfflineSessionHint();
      if (data.nextDestination === 'no_active_org') {
        setOrgId(null);
        setOrgName(null);
        setStage('no_active_org');
        return;
      }
      if (data.nextDestination === 'org_pending_deletion_recovery') {
        setOrgId(data.activeMembership?.orgId ?? null);
        setOrgName(data.activeMembership?.orgName ?? null);
        setStage('org_pending_deletion_recovery');
        return;
      }
      if (data.nextDestination === 'org_pending_deletion_blocked') {
        setStage('org_pending_deletion_blocked');
        return;
      }
      if (data.nextDestination === 'deep_link_unavailable') {
        if (data.activeMembership) {
          setOrgId(data.activeMembership.orgId);
          setOrgName(data.activeMembership.orgName);
          setOrgLogoUrl(data.activeMembership.orgLogoUrl ?? null);
          setOrgLifecycle(data.activeMembership.orgLifecycle);
          setRole(data.activeMembership.role);
          setIsPrimaryOwner(data.activeMembership.isPrimaryOwner);
        }
        setDeepLinkMessage(
          data.deepLinkUnavailableReason ?? 'This destination is unavailable or you no longer have access.'
        );
        setStage('deep_link_unavailable');
        return;
      }

      // Refresh project list silently for active workspace
      void webApiClient
        .listProjects()
        .then((res) => {
          setProjects(
            res.projects.map((p) => ({
              ...p,
              id: p.projectId,
              lifecycle: (p.lifecycle as ProjectLifecycleState) ?? 'active',
              syncState: 'server_accepted'
            }))
          );
          markList('projects', 'ready');
        })
        .catch(() => markList('projects', 'error'));

      routeToAuthorizedWorkspace(data);
    },
    [pendingInviteToken, routeToAuthorizedWorkspace, markList]
  );

  useEffect(() => {
    if (stage !== 'workspace' || isOffline) return;
    let active = true;
    let latest = 0;
    const refresh = async () => {
      const request = ++latest;
      try {
        const data = await webApiClient.getBootstrap();
        if (!active || request !== latest) return;
        if (data.nextDestination === 'terms_required') {
          // New terms were published. Work saved on this device stays where it is.
          clearOfflineSessionHint();
          setBootstrap(data);
          setStage('terms_required');
          return;
        }
        const m = data.activeMembership;
        if (!m || m.membershipId !== membershipId || !data.account.emailVerified ||
            !['workspace_home', 'workspace_restricted'].includes(data.nextDestination)) {
          active = false;
          clearOfflineSessionHint();
          setStage('loading');
          if (desktopBridge) await desktopBridge.lockLocalSession().catch(() => undefined);
          await clearBrowserOfflineDataOnSignOut().catch(() => undefined);
          resetSession();
          return;
        }
        setBootstrap(data);
        setOrgName(m.orgName);
        setOrgLogoUrl(m.orgLogoUrl ?? null);
        const authority = [m.membershipId, m.activationGeneration, m.role, m.authorizationEpoch].join('/');
        const accessChanged = Boolean(knownAuthority.current && knownAuthority.current !== authority);
        if (accessChanged) {
          searchGeneration.current++;
          // Access changed, so the server decides again which saved answers may still be shown.
          void conversations.reload();
          setConsolidatedNotices(null);
          // The page stays open, so nothing someone is typing is lost. The new Project list below closes what they may no longer see.
          setAccessVersion((version) => version + 1);
        }
        knownAuthority.current = authority;
        setRole(m.role);
        setIsPrimaryOwner(m.isPrimaryOwner);
        setOrgLifecycle(m.orgLifecycle);
        setProfileProviderIdentity(data.account.providerIdentity ?? null);
        if (data.account.displayName && data.account.displayName.trim()) {
          setProfileName(data.account.displayName);
        }
        const hint = loadOfflineSessionHint();
        if (hint?.membershipId === m.membershipId) {
          saveOfflineSessionHint({
            ...hint,
            orgName: m.orgName,
            orgLogoUrl: m.orgLogoUrl ?? null,
            role: m.role,
            isPrimaryOwner: m.isPrimaryOwner,
            orgLifecycle: m.orgLifecycle,
            displayName: data.account.displayName ?? hint.displayName,
            providerIdentity: data.account.providerIdentity ?? null
          });
        }
        void webApiClient
          .listProjects()
          .then((res) => {
            if (!active || request !== latest) return;
            const permitted: LocalProject[] = res.projects.map((p) => ({
              ...p,
              id: p.projectId,
              lifecycle: (p.lifecycle as ProjectLifecycleState) ?? 'active',
              syncState: 'server_accepted'
            }));
            setProjects((previous) => [
              ...permitted,
              ...previous.filter(
                (p) => p.syncState === 'pending_local' && !permitted.some((server) => server.id === p.id)
              )
            ]);
            markList('projects', 'ready');
          })
          .catch(() => {
            if (!active) return;
            // Access changed and could not be read again, so nothing is shown until it can.
            if (accessChanged) setProjects([]);
            markList('projects', 'error');
          });
      } catch (err) {
        if (active && request === latest && err instanceof ApiClientError && [401, 403].includes(err.statusCode)) {
          active = false;
          setStage('loading'); clearOfflineSessionHint();
          setThreadsByScope({});
          if (desktopBridge) await desktopBridge.signOutDesktop().catch(() => undefined);
          await clearBrowserOfflineDataOnSignOut().catch(() => undefined);
          resetSession();
        }
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [stage, isOffline, membershipId, desktopBridge, resetSession, markList]);

  useEffect(() => {
    if (route.view === 'org_settings' && route.tab === 'management' && role !== 'owner') {
      updateRoute({ view: 'org_settings', tab: 'general' });
    }
    if (orgLifecycle === 'restricted' && newProjectOpen) {
      setNewProjectOpen(false);
    }
  }, [route, role, orgLifecycle, newProjectOpen]);

  useEffect(() => {
    let active = true;
    if (stage !== 'workspace' || isOffline) {
      setConsolidatedNotices(null);
      return;
    }
    if (!isOffline) {
      void webApiClient
        .listConsolidatedNotifications()
        .then((res) => {
          if (active) setConsolidatedNotices(res.notifications);
        })
        .catch(() => {
          if (active) setConsolidatedNotices(null);
        });
    }
    return () => { active = false; };
  }, [stage, membershipId, isOffline, notificationsOpen, role, bootstrap?.activeMembership?.authorizationEpoch]);
  useEffect(() => {
    if (notificationsOpen) panel.current?.querySelector('button')?.focus();
  }, [notificationsOpen]);
  useTemporaryOverlay(notificationsOpen, {
    contains: (path) => path.some((target) => target === panel.current ||
      (target instanceof HTMLElement && target.matches('[data-testid="global-notifications-button"]'))),
    dismiss: (reason) => {
      setNotificationsOpen(false);
      if (reason === 'escape') document.querySelector<HTMLElement>('[data-testid="global-notifications-button"]')?.focus();
    }
  });

  // Authoritative Pre-Home bootstrap on initial mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // 1. Complete web PKCE callback if returning from Auth0 redirect
        if (initialIntent.callbackError) {
          const cancelledProof = (JSON.parse(sessionStorage.getItem(PKCE_STORAGE_KEY) ?? 'null') as { proof?: PendingProof } | null)?.proof;
          sessionStorage.removeItem(PKCE_STORAGE_KEY);
          window.history.replaceState(null, '', '/');
          if (cancelledProof) {
            const fresh = await webApiClient.getBootstrap();
            if (!active) return;
            await applyBootstrap(fresh, null);
            setRoute(cancelledProof.returnTo === 'security' ? { view: 'profile', tab: 'security' } : { view: 'org_settings', tab: cancelledProof.returnTo });
            setAccountNotice({ tone: 'error', text: 'Confirmation was cancelled. Nothing was changed.' });
            return;
          }
          if (!active) return;
          setAuthError(
            initialIntent.callbackError === 'access_denied'
              ? 'Sign-in was cancelled at the identity provider.'
              : 'Authentication could not be completed. Please try again.'
          );
          setStage('entry');
          return;
        }

        if (initialIntent.callbackCode && initialIntent.callbackState) {
          const exchangeKey = `${initialIntent.callbackCode}:${initialIntent.callbackState}`;
          let exchangePromise = inFlightPkceExchanges.get(exchangeKey);
          const finishProof = async (work: Promise<ProofOutcome>) => {
            const { returnTo, notice } = await work;
            const fresh = await webApiClient.getBootstrap();
            if (!active) return;
            await applyBootstrap(fresh, null);
            setRoute(returnTo === 'security' ? { view: 'profile', tab: 'security' } : { view: 'org_settings', tab: returnTo });
            setAccountNotice(notice);
          };
          const proofInFlight = inFlightProofs.get(exchangeKey);
          if (proofInFlight) return void (await finishProof(proofInFlight));

          if (!exchangePromise) {
            const savedRaw = sessionStorage.getItem(PKCE_STORAGE_KEY);
            sessionStorage.removeItem(PKCE_STORAGE_KEY);
            window.history.replaceState(null, '', '/');
            if (!savedRaw) {
              if (!active) return;
              setAuthError('Authentication session expired. Start sign-in again.');
              setStage('entry');
              return;
            }
            const saved = JSON.parse(savedRaw) as {
              proof?: PendingProof;
              codeVerifier: string;
              state: string;
              redirectUri: string;
              mode: AuthEntryIntent;
              inviteToken: string | null;
              deepLinkPath: string | null;
            };
            if (saved.state !== initialIntent.callbackState) {
              if (!active) return;
              setAuthError('Authentication state verification failed. Please sign in again.');
              setStage('entry');
              return;
            }
            if (saved.proof) {
              // The person is already signed in. The provider only confirmed them, or is being added as a sign-in method.
              const { purpose, provider, returnTo } = saved.proof;
              const providerProof = { code: initialIntent.callbackCode, codeVerifier: saved.codeVerifier, redirectUri: saved.redirectUri };
              const work: Promise<ProofOutcome> = (purpose === 'link'
                ? webApiClient.linkSignInMethod({ newProviderCode: providerProof, providerKind: provider }).then(() => `${METHOD_NAMES[provider]} sign-in was added.`)
                : webApiClient.reauthenticate(providerProof).then(() => 'You are confirmed for 15 minutes. Choose the action again.'))
                .then((text) => ({ returnTo, notice: { tone: 'success' as const, text } }),
                  (err: unknown) => ({ returnTo, notice: { tone: 'error' as const, text: err instanceof Error ? err.message : 'That could not be confirmed. Try again.' } }));
              // A code works once, so a page that starts twice shares the same request.
              inFlightProofs.set(exchangeKey, work);
              await finishProof(work);
              return;
            }
            exchangePromise = webApiClient
              .completePkceCallback({
                code: initialIntent.callbackCode,
                codeVerifier: saved.codeVerifier,
                redirectUri: saved.redirectUri,
                mode: saved.mode,
                deepLinkPath: saved.deepLinkPath ?? undefined
              })
              .then((res) => ({
                res,
                inviteToken: saved.inviteToken,
                deepLinkPath: saved.deepLinkPath
              }));
            inFlightPkceExchanges.set(exchangeKey, exchangePromise);
          }

          try {
            const { res, inviteToken: cbInvite, deepLinkPath: cbDeepLink } = await exchangePromise;
            inFlightPkceExchanges.delete(exchangeKey);
            if (!active) return;
            if (cbInvite) setPendingInviteToken(cbInvite);
            if (cbDeepLink) setPendingDeepLink(cbDeepLink);
            await applyBootstrap(res.bootstrap, cbInvite);
            return;
          } catch (err) {
            inFlightPkceExchanges.delete(exchangeKey);
            if (!active) return;
            if (err instanceof ApiClientError && err.details?.errorSubtype === 'IDENTITY_COLLISION') {
              setStage('identity_collision');
              return;
            }
            setAuthError(err instanceof Error ? err.message : 'Unable to complete sign-in.');
            setStage('entry');
            return;
          }
        }

        setBootstrapStageText('Restoring session...');
        // 2. Consume explicit ?verify= token link if present
        if (initialIntent.verifyToken) {
          window.history.replaceState(null, '', '/');
          const verRes = await webApiClient.verifyEmail({ token: initialIntent.verifyToken });
          if (!active) return;
          setVerificationMessage(verRes.message);
          if (!verRes.verified) {
            setVerificationExpiredInvalid(verRes.status === 'expired' ? 'expired' : 'invalid');
            setStage('verification_required');
            return;
          }
        }

        // 3. Handle explicit ?reset= password recovery link
        if (initialIntent.resetToken) {
          window.history.replaceState(null, '', '/');
          if (!active) return;
          setResetToken(initialIntent.resetToken);
          setStage('reset_password');
          return;
        }

        if (sessionStorage.getItem('cwos_local_signout')) {
          try {
            await webApiClient.signOut();
            sessionStorage.removeItem('cwos_local_signout');
          } catch { /* The local workspace stays locked while the server is unreachable. */ }
          if (active) setStage('entry');
          return;
        }

        // 4. Check backend session cookie/credentials first (authoritative!)
        try {
          const b = await webApiClient.getBootstrap(initialIntent.deepLinkPath ?? undefined);
          if (!active) return;
          await applyBootstrap(b, initialIntent.inviteToken);
          if (initialIntent.emailChangeToken) {
            window.history.replaceState(null, '', '/');
            const notice = await webApiClient.confirmEmailChange(initialIntent.emailChangeToken).then(
              (r) => ({ tone: 'success' as const, text: `Your email is now ${r.canonicalEmail}.` }),
              (err: unknown) => ({ tone: 'error' as const, text: err instanceof Error ? err.message : 'The email could not be confirmed.' }));
            const fresh = await webApiClient.getBootstrap();
            if (!active) return;
            await applyBootstrap(fresh, null);
            setRoute({ view: 'profile', tab: 'security' });
            setAccountNotice(notice);
          }
          return;
        } catch (err) {
          if (err instanceof ApiClientError && (err.statusCode === 401 || err.statusCode === 403)) {
            clearOfflineSessionHint();
            if (desktopBridge) await desktopBridge.signOutDesktop().catch(() => undefined);
          } else if (!desktopBridge && !(err instanceof ApiClientError)) {
            // Browser offline reload for previously authenticated active tab
            const hint = loadOfflineSessionHint();
            if (hint && !initialIntent.inviteToken) {
              if (!active) return;
              setAccountIdState(hint.accountId);
              setOrgId(hint.orgId);
              setOrgName(hint.orgName);
              setOrgLogoUrl(hint.orgLogoUrl ?? null);
              setMembershipId(hint.membershipId);
              setOrgLifecycle(hint.orgLifecycle);
              setRole(hint.role);
              setIsPrimaryOwner(hint.isPrimaryOwner);
              setUserEmail(hint.canonicalEmail);
              setProfileName(hint.displayName);
              setProfileProviderIdentity(hint.providerIdentity ?? null);
              setIsOffline(true);
              setBrowserOfflineScope({
                accountId: hint.accountId,
                orgId: hint.orgId,
                activationGeneration: hint.activationGeneration
              });
              await hydrateFromBrowserStore();
              setStage('workspace');
              return;
            }
          }
        }

        // 5. If invitation token is present while signed out, fetch non-confidential lookup
        if (initialIntent.inviteToken && new URLSearchParams(location.search).has('signin')) {
          setStage('entry');
          return;
        }
        if (initialIntent.inviteToken) {
          const lookup = await webApiClient.lookupInvitation(initialIntent.inviteToken);
          if (!active) return;
          setInvitationLookup(lookup);
          setStage('invitation');
          return;
        }

        // 6. Desktop offline workspace recovery ONLY if encrypted main session + valid 14-day lease exist
        if (desktopBridge) {
          const [deskAuth, leaseState] = await Promise.all([
            desktopBridge.getDesktopAuthState(),
            desktopBridge.getOfflineLeaseState().catch(() => null)
          ]);
          if (deskAuth.authenticated && deskAuth.emailVerified && leaseState?.valid && !leaseState.locked) {
            if (!active) return;
            setUserEmail(deskAuth.canonicalEmail ?? '');
            const identity = deskAuth.organisation;
            if (!identity || !['active', 'restricted'].includes(identity.orgLifecycle)) { setStage('entry'); return; }
            setOrgId(identity.orgId);
            setOrgName(identity.orgName);
            setOrgLogoUrl(identity.orgLogoUrl ?? null);
            setMembershipId(identity.membershipId);
            setAccountIdState(deskAuth.accountId);
            setOrgLifecycle(identity.orgLifecycle);
            setRole(identity.role ?? 'member');
            setIsPrimaryOwner(Boolean(identity.isPrimaryOwner));
            setIsOffline(true);
            setProfileName(deskAuth.displayName ?? '');
            setProfileProviderIdentity(deskAuth.providerIdentity ?? null);
            setStage('workspace');
            return;
          }
        }

        if (!active) return;
        setStage('entry');
      } catch {
        if (!active) return;
        setStage('entry');
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const [entryTerms, setEntryTerms] = useState<TermsDocument | null>(null);
  useEffect(() => {
    if (stage === 'entry') void webApiClient.getEntryConfig().then((r) => setEntryTerms(r.terms), () => undefined);
  }, [stage]);

  const signInMethods: SignInMethod[] = bootstrap?.account.linkedProviders?.length ? [...bootstrap.account.linkedProviders] : ['email_password'];
  const startProviderProof = async (proof: PendingProof) => {
    const redirectUri = `${window.location.origin}/auth/callback`;
    const challenge = await webApiClient.startPkce({ provider: proof.provider, mode: 'signin', redirectUri, promptLogin: true });
    sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify({ proof, codeVerifier: challenge.codeVerifier, state: challenge.state, redirectUri }));
    window.location.assign(challenge.authorizationUrl);
  };
  /** Loads the person's current account and role from the server, and moves to the page that fits. */
  const reloadAuthority = async () => {
    await applyBootstrap(await webApiClient.getBootstrap(), null);
  };

  const handleProviderAuth = async (method: AuthEntryMethod) => {
    setAuthError(null);
    if (desktopBridge) {
      setSubmitting(true);
      setAwaitingBrowserAuth(true);
      try {
        let res = await desktopBridge.startDesktopAuth({
          provider: method,
          mode: authMode,
          deepLinkPath: pendingDeepLink ?? undefined,
          inviteToken: pendingInviteToken ?? undefined
        });
        const deadline = Date.now() + 5 * 60_000;
        while (res.status === 'awaiting_browser' && Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 500));
          res = await desktopBridge.getDesktopAuthState();
        }
        if (res.status === 'awaiting_browser') {
          await desktopBridge.cancelDesktopAuth();
          setAuthError('Sign-in expired. Please try again.');
        } else if (res.status === 'cancelled' || res.status === 'error') {
          setAuthError(res.errorMessage ?? 'Sign-in cancelled.');
        } else if (res.authenticated) {
          const b = await webApiClient.getBootstrap(pendingDeepLink ?? undefined);
          await applyBootstrap(b);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to start browser authentication.');
      } finally {
        setAwaitingBrowserAuth(false);
        setSubmitting(false);
      }
      return;
    }

    if (method === 'email') {
      // Email route uses inline email + password fields directly below; focus email input smoothly
      return;
    }

    setSubmitting(true);
    try {
      const redirectUri = `${window.location.origin}/auth/callback`;
      const challenge = await webApiClient.startPkce({
        provider: method,
        mode: authMode,
        redirectUri,
        deepLinkPath: pendingDeepLink ?? undefined,
        inviteToken: pendingInviteToken ?? undefined
      });
      sessionStorage.setItem(
        PKCE_STORAGE_KEY,
        JSON.stringify({
          codeVerifier: challenge.codeVerifier,
          state: challenge.state,
          redirectUri,
          mode: authMode,
          inviteToken: pendingInviteToken,
          deepLinkPath: pendingDeepLink
        })
      );
      window.location.assign(challenge.authorizationUrl);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Identity provider unavailable right now.');
      setSubmitting(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setSubmitting(true);
    setAuthError(null);
    try {
      const res = await webApiClient.loginEmail({
        email,
        password,
        deepLinkPath: pendingDeepLink ?? undefined
      });
      await applyBootstrap(res.bootstrap);
    } catch (err) {
      if (err instanceof ApiClientError && err.details?.errorSubtype === 'IDENTITY_COLLISION') {
        setStage('identity_collision');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Invalid email or password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSignUp = async (params: {
    email: string;
    password: string;
    displayName?: string;
    termsAccepted: boolean;
    privacyAcknowledged: boolean;
    marketingOptIn: boolean;
  }) => {
    setSubmitting(true);
    setAuthError(null);
    try {
      const res = await webApiClient.signupEmail({
        email: params.email,
        password: params.password,
        displayName: params.displayName,
        termsAccepted: true,
        privacyAcknowledged: true,
        marketingOptIn: params.marketingOptIn,
        deepLinkPath: pendingDeepLink ?? undefined
      });
      await applyBootstrap(res.bootstrap);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Unable to create account with the supplied credentials. Check your details or try signing in.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptTerms = async () => {
    if (!bootstrap?.terms) return;
    setSubmitting(true);
    setAuthError(null);
    try {
      await webApiClient.acceptTerms(bootstrap.terms.version);
      await applyBootstrap(await webApiClient.getBootstrap(pendingDeepLink ?? undefined));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Your choice could not be saved. Try again.');
      if (err instanceof ApiClientError && err.code === 'CONFLICT') {
        await webApiClient.getBootstrap(pendingDeepLink ?? undefined).then(setBootstrap, () => undefined);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async (switchInvite?: string) => {
    setSubmitting(true);
    try {
      sessionStorage.setItem('cwos_local_signout', '1');
      await webApiClient.signOut().then(() => sessionStorage.removeItem('cwos_local_signout')).catch(() => undefined);
      if (desktopBridge) {
        await desktopBridge.signOutDesktop().catch(() => undefined);
      } else {
        await clearBrowserOfflineDataOnSignOut().catch(() => undefined);
      }
      clearOfflineSessionHint();
    } finally {
      setBootstrap(null);
      setAccountIdState(null);
      setOrgId(null);
      setOrgName(null);
      setOrgLogoUrl(null);
      setOrgGeneralSettings(null);
      setOwnerEntitlementExpiresAt(null);
      setOwnerTrialEndsAt(null);
      setMembershipId(null);
      setUserEmail('');
      setMyProfile(null);
      setProfileName('');
      setProfileProviderIdentity(null);
      setProfileDesignation('');
      setProfilePhone('');
      setConsolidatedNotices(null);
      setThreadsByScope({});
      setActiveThreadIdByScope({});
      setUserPins([]);
      setActivePinId(null);
      setAskOpen(false);
      setListStates({});

      setProjects([]);
      setSections([]);
      setSubsections([]);
      setSavedDrafts([]);
      setSyncConflicts([]);
      setQuarantinedItems([]);
      setWorkSpaceEntries([]);
      setWorkSpaceConnections([]);
      setWorkSpaceApprovedStages([]);
      setOrgStageSettings([]);
      setOrgManagedConnections([]);
      setWorkSpaceDashboardSummary(undefined);
      setWorkSpaceConflict(null);
      setTemporaryDashboardFilter(null);
      setUserPins([]);
      setAuthError(null);
      setPendingDeepLink(null);
      window.history.replaceState(null, '', switchInvite ? '/?invite=' + encodeURIComponent(switchInvite) + '&signin=1' : '/');
      setStage('entry');
      setSubmitting(false);
      resetSession();
    }
  };

  const handleCreateOrganisation = async () => {
    setSubmitting(true);
    setCreateOrgError(null);
    try {
      await webApiClient.createOrganisation({
        displayName: createOrgName.trim(),
        idempotencyKey: createOrgIdemKey
      });
      setCreateOrgName('');
      setCreateOrgIdemKey(crypto.randomUUID());
      const freshBootstrap = await webApiClient.getBootstrap(pendingDeepLink ?? undefined);
      await applyBootstrap(freshBootstrap, null);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'SINGLE_ACTIVE_ORG_LIMIT') {
        const freshBootstrap = await webApiClient.getBootstrap().catch(() => null);
        if (freshBootstrap?.activeMembership) {
          await applyBootstrap(freshBootstrap, null);
          return;
        }
      }
      setCreateOrgError(
        err instanceof Error
          ? err.message
          : 'Unable to create Organisation right now. Retry safely — your name has been preserved.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (acceptTarget: { token?: string; orgId?: string; inviteId?: string }) => {
    setSubmitting(true);
    try {
      await webApiClient.acceptInvitation(acceptTarget);
      setPendingInviteToken(null);
      setInvitationLookup(null);
      window.history.replaceState(null, '', '/');
      const freshBootstrap = await webApiClient.getBootstrap(pendingDeepLink ?? undefined);
      await applyBootstrap(freshBootstrap, null);
    } catch (err) {
      setInvitationLookup((prev) =>
        prev
          ? {
              ...prev,
              message: err instanceof Error ? err.message : 'Unable to accept invitation.'
            }
          : null
      );
    } finally {
      setSubmitting(false);
    }
  };

  const refreshProjectDocuments = useCallback(
    async (projectId: string, includeHidden = false) => {
      if (isOffline) return;
      try {
        const [docsRes, prefsRes] = await Promise.all([
          webApiClient.getProjectDocuments(projectId, includeHidden),
          webApiClient.getProjectDocumentsPreferences().catch(() => DEFAULT_PROJECT_DOCUMENTS_PREFERENCES)
        ]);
        setProjectDocumentsPrefs(prefsRes);
        setProjectDocumentsConnsByProj((prev) => ({
          ...prev,
          [projectId]: docsRes.connections
        }));
        setProjectDocumentsEntriesByProj((prev) => ({
          ...prev,
          [projectId]: docsRes.entries.map((e) => ({
            inclusionId: e.primaryInclusionId,
            physicalIdentityId: e.physicalIdentityId,
            overlappingInclusionIds: e.overlappingInclusionIds,
            connectionId: e.connectionId,
            connectionDisplayName: e.connectionDisplayName,
            providerKind: e.providerKind,
            displayName: e.displayName,
            isDirectory: e.isDirectory,
            isFolderRoot: e.isFolderRoot,
            relativePath: e.relativePath,
            parentRelativePath: e.parentRelativePath,
            availability: e.availability,
            hiddenFromSection: e.hiddenFromSection,
            isDisconnected: e.availability === 'disconnected',
            storageLocationLabel: e.storageLocationLabel,
            fileSizeBytes: e.fileSizeBytes,
            lastModifiedAt: e.lastModifiedAt,
            fileType: e.fileType
          }))
        }));
        setOverviewAllDocsByProj((prev) => ({
          ...prev,
          [projectId]: docsRes.entries.map((e) => ({
            inclusionId: e.primaryInclusionId,
            physicalIdentityId: e.physicalIdentityId,
            connectionId: e.connectionId,
            connectionDisplayName: e.connectionDisplayName,
            providerKind: e.providerKind,
            displayName: e.displayName,
            isDirectory: e.isDirectory,
            relativePath: e.relativePath,
            availability: e.availability,
            storageLocationLabel: e.storageLocationLabel,
            hasDuplicateName: false
          }))
        }));
        markList(`overview:${projectId}`, 'ready');
      } catch {
        // Keep existing cached entries offline/restricted
        markList(`overview:${projectId}`, 'error');
      }
    },
    [isOffline, markList]
  );

  const refreshProjectOverview = useCallback(
    async (projectId: string) => {
      setUntitledNoteDraft(loadLocalUntitledNoteDraft(projectId));
      if (isOffline) return;
      try {
        const [overviewRes, docsRes, connRes, docPrefsRes] = await Promise.all([
          webApiClient.getProjectOverview(projectId),
          webApiClient.getProjectDocuments(projectId, false),
          webApiClient.listConnectionsByScope('organisation').catch(() => ({ connections: [] })),
          webApiClient.getProjectDocumentsPreferences().catch(() => DEFAULT_PROJECT_DOCUMENTS_PREFERENCES)
        ]);
        setProjectDocumentsPrefs(docPrefsRes);
        setProjectDocumentsConnsByProj((prev) => ({
          ...prev,
          [projectId]: docsRes.connections
        }));
        setProjectDocumentsEntriesByProj((prev) => ({
          ...prev,
          [projectId]: docsRes.entries.map((e) => ({
            inclusionId: e.primaryInclusionId,
            physicalIdentityId: e.physicalIdentityId,
            overlappingInclusionIds: e.overlappingInclusionIds,
            connectionId: e.connectionId,
            connectionDisplayName: e.connectionDisplayName,
            providerKind: e.providerKind,
            displayName: e.displayName,
            isDirectory: e.isDirectory,
            isFolderRoot: e.isFolderRoot,
            relativePath: e.relativePath,
            parentRelativePath: e.parentRelativePath,
            availability: e.availability,
            hiddenFromSection: e.hiddenFromSection,
            isDisconnected: e.availability === 'disconnected',
            storageLocationLabel: e.storageLocationLabel,
            fileSizeBytes: e.fileSizeBytes,
            lastModifiedAt: e.lastModifiedAt,
            fileType: e.fileType
          }))
        }));

        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  aboutContent: overviewRes.project.aboutContent,
                  aboutRevision: overviewRes.project.aboutRevision
                }
              : p
          )
        );
        setOverviewCategoriesByProj((prev) => ({
          ...prev,
          [projectId]: overviewRes.categories
        }));
        setOverviewDocsPreviewByProj((prev) => ({
          ...prev,
          [projectId]: overviewRes.documentsPreview
        }));
        setOverviewAllDocsByProj((prev) => ({
          ...prev,
          [projectId]: docsRes.entries.map((e) => ({
            inclusionId: e.primaryInclusionId,
            physicalIdentityId: e.physicalIdentityId,
            connectionId: e.connectionId,
            connectionDisplayName: e.connectionDisplayName,
            providerKind: e.providerKind,
            displayName: e.displayName,
            isDirectory: e.isDirectory,
            relativePath: e.relativePath,
            availability: e.availability,
            storageLocationLabel: e.storageLocationLabel,
            hasDuplicateName: false
          }))
        }));
        setNotesViewPreferences(overviewRes.preferences);
        setOverviewAttachDefaultByProj((prev) => ({
          ...prev,
          [projectId]: overviewRes.attachmentDefault
        }));
        setOverviewStorageDestinations(
          connRes.connections
            .filter((c) => !c.disconnectedAt)
            .map((c) => ({
              connectionId: c.connectionId,
              displayName: c.displayName,
              providerKind: c.providerKind,
              state: c.state,
              scopeOwnership: c.scopeOwnership
            }))
        );
        const linkables: OverviewLinkableFileOption[] = docsRes.entries
          .filter((e) => !e.isDirectory)
          .map((e) => ({
            connectionId: e.connectionId,
            connectionDisplayName: e.connectionDisplayName,
            providerKind: e.providerKind,
            physicalIdentityId: e.physicalIdentityId,
            displayName: e.displayName,
            relativePath: e.relativePath
          }));
        setOverviewLinkableFiles(linkables);
        markList(`overview:${projectId}`, 'ready');
      } catch {
        // Offline or restricted — keep local cache intact
        markList(`overview:${projectId}`, 'error');
      }
    },
    [isOffline, markList]
  );

  const refreshOrgLibrary = useCallback(
    async (includeHidden = false) => {
      if (isOffline) return;
      try {
        const [res, prefs] = await Promise.all([
          webApiClient.getOrganisationLibrary(includeHidden),
          webApiClient.getLibraryPreferences('organisation_library').catch(() => DEFAULT_LIBRARY_VIEW_PREFERENCES)
        ]);
        setOrgLibraryPrefs(prefs);
        setOrgLibraryConnections(res.connections);
        setOrgLibraryEntries(
          res.entries.map((e) => ({
            inclusionId: e.primaryInclusionId,
            physicalIdentityId: e.physicalIdentityId,
            overlappingInclusionIds: e.overlappingInclusionIds,
            connectionId: e.connectionId,
            connectionDisplayName: e.connectionDisplayName,
            providerKind: e.providerKind,
            sectionScope: 'organisation_library',
            displayName: e.displayName,
            isDirectory: e.isDirectory,
            isFolderRoot: e.isFolderRoot,
            relativePath: e.relativePath,
            parentRelativePath: e.parentRelativePath,
            availability: e.availability,
            hiddenFromSection: e.hiddenFromSection,
            isDisconnected: e.availability === 'disconnected',
            storageLocationLabel: e.storageLocationLabel,
            fileSizeBytes: e.fileSizeBytes,
            lastModifiedAt: e.lastModifiedAt,
            fileType: e.fileType,
            description: e.isDirectory ? null : (e.contextMetadata?.description ?? null),
            descriptionRowRevision: e.contextMetadata?.rowRevision ?? 1,
            descriptionUpdatedAt: e.contextMetadata?.updatedAt ?? null
          }))
        );
        markList('library', 'ready');
      } catch {
        // Keep last-known cached state offline
        markList('library', 'error');
      }
    },
    [isOffline, markList]
  );

  const refreshProjectLibrary = useCallback(
    async (projectId: string, includeHidden = false) => {
      if (isOffline) return;
      try {
        const [res, prefs] = await Promise.all([
          webApiClient.getProjectLibrary(projectId, includeHidden),
          webApiClient.getLibraryPreferences('project_library').catch(() => DEFAULT_LIBRARY_VIEW_PREFERENCES)
        ]);
        setProjectLibraryPrefs(prefs);
        setProjectLibraryConnsByProj((prev) => ({ ...prev, [projectId]: res.connections }));
        setProjectLibraryEntriesByProj((prev) => ({
          ...prev,
          [projectId]: res.entries.map((e) => ({
            inclusionId: e.primaryInclusionId,
            physicalIdentityId: e.physicalIdentityId,
            overlappingInclusionIds: e.overlappingInclusionIds,
            connectionId: e.connectionId,
            connectionDisplayName: e.connectionDisplayName,
            providerKind: e.providerKind,
            sectionScope: 'project_library',
            displayName: e.displayName,
            isDirectory: e.isDirectory,
            isFolderRoot: e.isFolderRoot,
            relativePath: e.relativePath,
            parentRelativePath: e.parentRelativePath,
            availability: e.availability,
            hiddenFromSection: e.hiddenFromSection,
            isDisconnected: e.availability === 'disconnected',
            storageLocationLabel: e.storageLocationLabel,
            fileSizeBytes: e.fileSizeBytes,
            lastModifiedAt: e.lastModifiedAt,
            fileType: e.fileType,
            description: e.isDirectory ? null : (e.contextMetadata?.description ?? null),
            descriptionRowRevision: e.contextMetadata?.rowRevision ?? 1,
            descriptionUpdatedAt: e.contextMetadata?.updatedAt ?? null
          }))
        }));
        markList(`library:${projectId}`, 'ready');
      } catch {
        // Keep last-known cached state offline
        markList(`library:${projectId}`, 'error');
      }
    },
    [isOffline, markList]
  );

  const [duplicateFlags, setDuplicateFlags] = useState<DuplicateFlag[]>([]);
  const refreshContactsDirectory = useCallback(async () => {
    if (isOffline) return;
    try {
      const [activeP, archP, activeC, archC] = await Promise.all([
        webApiClient.listContactPeople('active'),
        webApiClient.listContactPeople('archived'),
        webApiClient.listContactCompanies('active'),
        webApiClient.listContactCompanies('archived')
      ]);
      setDuplicateFlags(await webApiClient.listDuplicateFlags());
      setContactPeople(activeP.people);
      setArchivedContactPeople(archP.people);
      setContactCompanies(activeC.companies);
      setArchivedContactCompanies(archC.companies);
      markList('contacts', 'ready');
    } catch {
      // Keep last-known contacts state offline
      markList('contacts', 'error');
    }
  }, [isOffline, markList]);

  const refreshProjectContacts = useCallback(
    async (projectId: string) => {
      if (isOffline) return;
      try {
        const [projRes] = await Promise.all([
          webApiClient.listProjectContacts(projectId),
          refreshContactsDirectory()
        ]);
        setProjectContactsByProj((prev) => ({ ...prev, [projectId]: projRes }));
        markList(`contacts:${projectId}`, 'ready');
      } catch {
        // Keep last-known state
        markList(`contacts:${projectId}`, 'error');
      }
    },
    [isOffline, refreshContactsDirectory, markList]
  );

  const taskProjects = projects
    .filter((p) => (p.lifecycle ?? 'active') === 'active')
    .map((p) => ({
      projectId: p.id,
      name: p.name,
      canEdit: p.effectiveAccess === 'edit' || p.effectiveAccess === 'full'
    }));

  /** Opens a Task in its Project when that Project is accessible, otherwise in My Work. */
  const openTask = (taskId: string, projectId: string | null) => {
    setOpenTaskId(taskId);
    setRoute(
      projectId && projects.some((p) => p.id === projectId)
        ? { view: 'project', origin: 'projects', projectId, destination: 'project_tasks', dashboardOpen: false }
        : { view: 'my_work', section: 'tasks' }
    );
  };

  /** Opens something shared in Chat at its normal place. Each destination checks access again. */
  const openChatRecord = (item: { refKind: string | null; refId: string | null; refProjectId: string | null }) => {
    if (!item.refId) return;
    const projectId = item.refKind === 'project' ? item.refId : item.refProjectId;
    if (item.refKind === 'task') {
      openTask(item.refId, projectId);
      return;
    }
    if (item.refKind === 'library_document') {
      setRoute({ view: 'library' });
      return;
    }
    if (item.refKind === 'meeting') {
      openMeetingOnArrival.current = item.refId;
      setRoute(projectId
        ? { view: 'project', origin: 'projects', projectId, destination: 'project_meetings', dashboardOpen: false }
        : { view: 'my_work', section: 'meetings' });
      return;
    }
    if (projectId) {
      setRoute({ view: 'project', origin: 'projects', projectId, destination: item.refKind === 'note' ? 'overview' : 'work_space', dashboardOpen: false });
    }
  };

  const renderTasks = (scope: 'my_work' | 'project', proj?: LocalProject) =>
    accountIdState && membershipId && orgId ? (
      <>
        <TasksDestination
          key={scope === 'project' ? proj!.id : 'my_work'}
          scope={scope}
          project={
            proj
              ? {
                  id: proj.id,
                  name: proj.name,
                  canEdit:
                    (proj.lifecycle ?? 'active') === 'active' &&
                    (proj.effectiveAccess === 'edit' || proj.effectiveAccess === 'full')
                }
              : undefined
          }
          projects={taskProjects}
          viewer={{ accountId: accountIdState, membershipId, orgId }}
          orgLifecycle={orgLifecycle}
          isOffline={isOffline}
          store={taskStore}
          onSync={syncWorkspaceState}
          openTaskId={openTaskId}
          onOpenTaskHandled={clearOpenTask}
          accessVersion={accessVersion}
          drillDown={scope === 'project' ? taskDrillDown : null}
          onDrillDownEnd={() => setTaskDrillDown(null)}
          onAddToBoard={(task) => setBoardRecord({ targetKind: 'task', targetId: task.id, label: task.title, projectId: task.projectId })}
        />
        {quarantineNotice}
      </>
    ) : null;

  const scheduleScopeProjectId =
    route.view === 'project' && route.destination === 'project_schedule' ? route.projectId : null;
  const scheduleScopeActive =
    (route.view === 'my_work' && route.section === 'schedule') || scheduleScopeProjectId !== null;

  const [openScheduleItemId, setOpenScheduleItemId] = useState<string | null>(null);
  const clearOpenScheduleItem = useCallback(() => setOpenScheduleItemId(null), []);
  const [scheduleTab, setScheduleTab] = useState<'calendar' | 'reminders'>('calendar');
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(null);
  const openScheduleItem = (itemId: string, projectId: string | null = null) => {
    setOpenScheduleItemId(itemId);
    setRoute(projectId ? { view: 'project', origin: 'projects', projectId, destination: 'project_schedule', dashboardOpen: false } : { view: 'my_work', section: 'schedule' });
  };
  const [scheduleContacts, setScheduleContacts] = useState<SchedulePeople['contacts']>([]);
  /** The people who can be invited, for Schedule and Meetings. */
  const refreshSchedulePeople = useCallback(async () => {
    const [members, teams, contacts] = await Promise.all([webApiClient.listActiveMembers(), webApiClient.listTeams({}), webApiClient.listContactPeople()]);
    setScheduleMembers(members.members);
    setScheduleTeams(teams.teams.map((t) => ({ teamId: t.teamId, name: t.name })));
    setScheduleContacts(contacts.people.flatMap((c) => (c.emails[0] ? [{ contactPersonId: c.id, name: c.name, email: c.emails[0] }] : [])));
  }, []);

  const latestScheduleScope = React.useRef<string | null>(null);
  const refreshSchedule = useCallback(async () => {
    latestScheduleScope.current = scheduleScopeProjectId;
    if (isOffline) return;
    // Ignore a slow response for a Project the user has already left.
    const superseded = () => latestScheduleScope.current !== scheduleScopeProjectId;
    try {
      const scope = scheduleScopeProjectId ? 'project' : 'my_work';
      const [prefs] = await Promise.all([webApiClient.getScheduleViewPreferences(scope), refreshSchedulePeople()]);
      if (superseded()) return;
      setSchedulePrefs(prefs);
      if (scheduleScopeProjectId) {
        const [res, remRes] = await Promise.all([
          webApiClient.listProjectSchedule(scheduleScopeProjectId, prefs.showCancelled),
          webApiClient.listReminders(scheduleScopeProjectId)
        ]);
        if (superseded()) return;
        setScheduleItems(res.items);
        setScheduleOrientation(res.orientation);
        setScheduleReminders(remRes);
      } else {
        const [res, remRes] = await Promise.all([
          webApiClient.listMyWorkSchedule(prefs.showCancelled),
          webApiClient.listReminders()
        ]);
        if (superseded()) return;
        setScheduleItems(res.items);
        setScheduleOrientation('');
        setScheduleReminders(remRes);
      }
      markList('schedule', 'ready', scheduleScopeProjectId ?? '');
    } catch {
      // Keep last-known authorised Schedule state
      if (!superseded()) markList('schedule', 'error', scheduleScopeProjectId ?? '');
    }
  }, [isOffline, scheduleScopeProjectId, markList, refreshSchedulePeople]);

  useEffect(() => {
    if (stage === 'workspace' && scheduleScopeActive) {
      void refreshSchedule();
    }
  }, [stage, scheduleScopeActive, scheduleScopeProjectId, refreshSchedule]);

  const openSearchResult = (item: ConversationEvidenceItem) => {
    const { sourceType, sourceRecordId: id, projectId = null } = item;
    if (projectId && !projects.some((p) => p.id === projectId)) {
      setDeepLinkMessage('This item is unavailable or you no longer have access.');
      setStage('deep_link_unavailable');
      return;
    }
    const inProject = (destination: ProjectDestination) => setRoute({ view: 'project', origin: 'projects', projectId: projectId!, destination, dashboardOpen: false });
    if (sourceType === 'task') openTask(id, projectId);
    else if (sourceType === 'meeting') openMeeting(id, projectId);
    else if (sourceType === 'event') openScheduleItem(id, projectId);
    else if (sourceType === 'member' || sourceType === 'team') setRoute({ view: 'people' });
    else if (sourceType === 'person_contact' || sourceType === 'company_contact') setRoute({ view: 'contacts' });
    else if (sourceType === 'personal_board') { setRoute({ view: 'my_work', section: 'boards' }); void openVisualBoard(id); }
    else if (item.section) void handleOpenQuickAccessItem({ id: '', targetKind: 'work_space_file', targetId: id, projectId, label: item.sourceTitle ?? '', sectionScope: item.section });
    else if (projectId) inProject(sourceType === 'project' ? 'work_space' : 'overview');
  };
  directRequestRef.current = (request, projectId) => {
    if (request.kind === 'new_project') {
      openNewProjectDialog();
      setNewProjectName(request.name);
      return;
    }
    void refreshSchedulePeople().catch(() => undefined);
    setReminderDraft({ description: request.description, localDate: request.localDate, localTime: request.localTime, projectId });
  };

  const openReference = (target: RecordReference) => {
    if (target.targetKind === 'schedule_event') return openScheduleItem(target.targetId);
    void handleOpenQuickAccessItem({ id: '', targetKind: target.targetKind, targetId: target.targetId, projectId: target.projectId, label: target.label });
  };
  const scheduleActions = useScheduleActions({ refresh: refreshSchedule, projectId: scheduleScopeProjectId, openReference });
  const schedulePeople = useMemo<SchedulePeople>(
    () => ({ myMembershipId: membershipId, members: scheduleMembers, teams: scheduleTeams, contacts: scheduleContacts }),
    [membershipId, scheduleMembers, scheduleTeams, scheduleContacts]);

  const reminderActions: ReminderActions = {
    create: async (input) => {
      await webApiClient.createReminder({ ...input, sourceKind: input.projectId ? 'project' : 'standalone', sourceId: input.projectId, timingKind: 'fixed' });
      await refreshSchedule();
    },
    update: async (reminderId, input) => {
      await webApiClient.updateReminder(reminderId, { ...input });
      await refreshSchedule();
    },
    dismiss: async (occurrenceId) => {
      await webApiClient.dismissReminderOccurrence(occurrenceId);
      await refreshSchedule();
    },
    remove: async (reminderId) => {
      await webApiClient.deleteReminder(reminderId);
      await refreshSchedule();
    },
    openSource: (reminder) => {
      if (reminder.sourceKind === 'task') openTask(reminder.sourceId!, reminder.projectId);
      else if (reminder.sourceKind === 'meeting') openMeeting(reminder.sourceId!, null);
      else if (reminder.sourceKind === 'project') openPersonalProject(reminder.sourceId!);
      else if (reminder.sourceId) openScheduleItem(reminder.sourceId);
    }
  };

  const renderScheduleWorkspace = (scope: 'my_work' | 'project', proj?: LocalProject) => (
    <ScheduleWorkspace
      loadState={listState('schedule', scheduleScopeProjectId ?? '')}
      onReload={() => reloadList('schedule', refreshSchedule)}
      scope={scope}
      currentProjectId={proj?.id}
      currentProjectName={proj?.name}
      actorRole={role}
      canCreate={
        orgLifecycle !== 'restricted' &&
        (scope === 'my_work' ||
          proj?.effectiveAccess === 'edit' ||
          proj?.effectiveAccess === 'full')
      }
      isRestricted={orgLifecycle === 'restricted' || isOffline}
      orientationSummary={scheduleOrientation}
      items={scheduleItems}
      preferences={schedulePrefs}
      people={schedulePeople}
      projects={projects.map((p) => ({
        projectId: p.id,
        name: p.name,
        canEdit: p.effectiveAccess === 'edit' || p.effectiveAccess === 'full'
      }))}
      actions={scheduleActions}
      activeTab={scheduleTab}
      onTabChange={setScheduleTab}
      openItemId={openScheduleItemId}
      onOpenItemHandled={clearOpenScheduleItem}
      onUpdatePreferences={async (patch) => {
        setSchedulePrefs((prev) => ({ ...prev, ...patch }));
        try {
          const next = await webApiClient.updateScheduleViewPreferences({ scope, ...patch });
          setSchedulePrefs(next);
          if (patch.showCancelled !== undefined) {
            await refreshSchedule();
          }
        } catch {
          // Keep optimistic local view preference if offline or API is temporarily unavailable
        }
      }}
      onAddToBoard={addScheduleItemToBoard}
      onOpenInMeetings={(meetingId) => openMeeting(meetingId, proj?.id ?? null)}
      reminders={scheduleReminders}
      reminderActions={reminderActions}
    />
  );

  const meetingsScopeProjectId =
    route.view === 'project' && route.destination === 'project_meetings' ? route.projectId : null;
  const meetingsScopeActive =
    (route.view === 'my_work' && route.section === 'meetings') || meetingsScopeProjectId !== null;

  const latestMeetingsScope = React.useRef<string | null>(null);
  const refreshMeetings = useCallback(
    async (includeCancelled = false) => {
      latestMeetingsScope.current = meetingsScopeProjectId;
      if (isOffline) return;
      const superseded = () => latestMeetingsScope.current !== meetingsScopeProjectId;
      try {
        if (meetingsScopeProjectId) {
          const res = await webApiClient.listProjectMeetings(
            meetingsScopeProjectId,
            includeCancelled
          );
          if (superseded()) return;
          setMeetingsUpcoming(res.upcoming);
          setMeetingsPast(res.past);
          setMeetingsOrientation(res.orientation);
        } else {
          const res = await webApiClient.listMyWorkMeetings(includeCancelled);
          if (superseded()) return;
          setMeetingsUpcoming(res.upcoming);
          setMeetingsPast(res.past);
          setMeetingsOrientation('');
        }
        markList('meetings', 'ready', meetingsScopeProjectId ?? '');
      } catch {
        // Keep last-known authorised Meetings state
        if (!superseded()) markList('meetings', 'error', meetingsScopeProjectId ?? '');
      }
    },
    [isOffline, meetingsScopeProjectId, markList]
  );

  const selectMeeting = useCallback(async (meetingId: string | null) => {
    if (!meetingId) {
      setActiveMeetingWorkspace(null);
      return;
    }
    try {
      setActiveMeetingWorkspace(await webApiClient.getMeetingWorkspace(meetingId));
    } catch {
      setActiveMeetingWorkspace(null);
    }
  }, []);

  useEffect(() => {
    if (stage === 'workspace' && meetingsScopeActive) {
      const arriving = openMeetingOnArrival.current;
      openMeetingOnArrival.current = null;
      void selectMeeting(arriving);
      void refreshMeetings();
      if (!isOffline) void refreshSchedulePeople().catch(() => undefined);
    }
  }, [stage, isOffline, meetingsScopeActive, meetingsScopeProjectId, refreshMeetings, refreshSchedulePeople, selectMeeting]);

  const reloadOpenLists = React.useRef<() => void>(() => undefined);
  reloadOpenLists.current = () => {
    if (scheduleScopeActive) void refreshSchedule();
    if (meetingsScopeActive) {
      void refreshMeetings();
      if (activeMeetingWorkspace) void selectMeeting(activeMeetingWorkspace.meeting.id);
    }
    if (route.view === 'contacts') void refreshContactsDirectory();
    if (route.view === 'project' && route.destination === 'team') void refreshProjectTeam(route.projectId);
  };
  useEffect(() => { if (accessVersion) reloadOpenLists.current(); }, [accessVersion]);

  const openMeeting = (meetingId: string, projectId: string | null) => {
    const next: WorkspaceRoute = projectId
      ? { view: 'project', origin: 'my_work', projectId, destination: 'project_meetings', dashboardOpen: false } : { view: 'my_work', section: 'meetings' };
    if (meetingsScopeActive && meetingsScopeProjectId === projectId) void selectMeeting(meetingId);
    else openMeetingOnArrival.current = meetingId;
    setRoute(next);
  };
  const meetingActions = useScheduleActions({
    projectId: meetingsScopeProjectId, openReference,
    refresh: async () => { await Promise.all([refreshMeetings(), activeMeetingWorkspace ? selectMeeting(activeMeetingWorkspace.meeting.id) : null]); }
  });

  const renderMeetingsWorkspace = (scope: 'my_work' | 'project', proj?: LocalProject) => (
    <MeetingsWorkspace
      loadState={listState('meetings', meetingsScopeProjectId ?? '')}
      onReload={() => reloadList('meetings', () => refreshMeetings())}
      scope={scope}
      currentProjectId={proj?.id}
      currentProjectName={proj?.name}
      canCreate={
        orgLifecycle !== 'restricted' &&
        (scope === 'my_work' ||
          proj?.effectiveAccess === 'edit' ||
          proj?.effectiveAccess === 'full')
      }
      isRestricted={orgLifecycle === 'restricted' || isOffline}
      orientationSummary={meetingsOrientation}
      upcoming={meetingsUpcoming}
      past={meetingsPast}
      activeMeeting={activeMeetingWorkspace}
      projects={projects.map((p) => ({
        projectId: p.id,
        name: p.name,
        canEdit: p.effectiveAccess === 'edit' || p.effectiveAccess === 'full'
      }))}
      onSelectMeeting={selectMeeting}
      people={schedulePeople}
      actions={meetingActions}
      onSaveContent={async (meetingId, docKind, contentHtml, expectedRevision) => {
        // The page keeps its own text while someone writes, so only the new revision is needed here.
        const saved = await webApiClient.updateMeetingContent(meetingId, { docKind, contentHtml, expectedRevision });
        setActiveMeetingWorkspace((current) => (current?.meeting.id !== meetingId ? current : {
          ...current, ...(docKind === 'agenda' ? { agendaHtml: contentHtml, agendaRevision: saved.revision } : { minutesHtml: contentHtml, minutesRevision: saved.revision })
        }));
        return saved;
      }}
      onCreateRelatedTask={async (meetingId, title, projectId) => {
        const created = await webApiClient.createTask({
          title,
          projectId,
          meetingId
        });
        await webApiClient.linkMeetingTask(meetingId, created.task.id);
        await selectMeeting(meetingId);
      }}
      onUnlinkRelatedTask={async (meetingId, taskId) => {
        await webApiClient.unlinkMeetingTask(meetingId, taskId);
        await selectMeeting(meetingId);
      }}
      onRelinkRelatedTask={async (meetingId, taskId) => {
        await webApiClient.linkMeetingTask(meetingId, taskId);
        await selectMeeting(meetingId);
      }}
      onFindTasks={async (query) => {
        const meetingProjectId = activeMeetingWorkspace?.meeting.projectId;
        const lists = await Promise.all([webApiClient.listMyWorkTasks(), ...(meetingProjectId ? [webApiClient.listProjectTasks(meetingProjectId)] : [])]);
        const found = new Map(lists.flatMap((list) => list.tasks).filter((task) => task.title.toLowerCase().includes(query.trim().toLowerCase())).map((task) => [task.id, task]));
        return [...found.values()].slice(0, 40).map((task) => ({ id: task.id, title: task.title, detail: task.projectName ?? 'No Project' }));
      }}
      onAddToBoard={addScheduleItemToBoard}
      onCopyLink={(meetingId) => navigator.clipboard.writeText(`${window.location.origin}/my-work/meetings/${meetingId}`)}
      onOpenInSchedule={() => { if (activeMeetingWorkspace) openScheduleItem(activeMeetingWorkspace.meeting.id, proj?.id ?? null); }}
      onToggleShowCancelled={(show) => void refreshMeetings(show)}
      onAddRelatedItem={async (meetingId, input) => {
        await webApiClient.addMeetingRelatedItem(meetingId, input);
        await selectMeeting(meetingId);
      }}
      onRemoveRelatedItem={async (meetingId, relatedId) => {
        await webApiClient.removeMeetingRelatedItem(meetingId, relatedId);
        await selectMeeting(meetingId);
      }}
    />
  );

  const [visualBoards, setVisualBoards] = useState<VisualBoardMeta[]>([]);
  const [boardTemplates, setBoardTemplates] = useState<BoardTemplateDefinition[]>([]);
  const [boardOrgMembers, setBoardOrgMembers] = useState<Array<{ accountId: string; displayName: string; email: string }>>([]);
  const [activeVisualBoard, setActiveVisualBoard] = useState<VisualBoardWorkspacePayload | null>(null);
  const [focusBoardItemId, setFocusBoardItemId] = useState<string | null>(null);

  const refreshPersonalBoards = useCallback(async () => {
    if (isOffline) return;
    try {
      const [legacyRes, visualRes, tplRes, membersRes] = await Promise.all([
        webApiClient.listPersonalBoards().catch(() => null),
        webApiClient.listVisualBoards().catch(() => null),
        webApiClient.listBoardTemplates().catch(() => null),
        webApiClient.listActiveMembers().catch(() => null)
      ]);
      if (legacyRes) setPersonalBoards(legacyRes.boards);
      if (visualRes) setVisualBoards(visualRes.boards);
      markList('boards', visualRes ? 'ready' : 'error');
      if (tplRes) setBoardTemplates(tplRes.templates);
      if (membersRes) {
        setBoardOrgMembers(
          membersRes.members.map((m) => ({
            accountId: m.accountId,
            displayName: m.displayName || m.canonicalEmail,
            email: m.canonicalEmail
          }))
        );
      }
    } catch {
      // Keep last-known personal Boards
    }
  }, [isOffline, markList]);

  const openVisualBoard = useCallback(async (boardId: string | null, itemId: string | null = null) => {
    setFocusBoardItemId(itemId);
    if (!boardId) {
      setActiveVisualBoard(null);
      setActiveBoardDetails(null);
      return;
    }
    try {
      const ws = await webApiClient.getVisualBoardWorkspace(boardId);
      setActiveVisualBoard(ws);
    } catch {
      setActiveVisualBoard(null);
    }
  }, []);

  const _selectPersonalBoard = useCallback(async (boardId: string | null) => {
    await openVisualBoard(boardId);
  }, [openVisualBoard]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'my_work' && route.section === 'boards') {
      void refreshPersonalBoards();
    }
  }, [stage, route, refreshPersonalBoards]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'contacts') {
      void refreshContactsDirectory();
    } else if (stage === 'workspace' && route.view === 'project' && route.destination === 'contacts') {
      void refreshProjectContacts(route.projectId);
    }
  }, [stage, route, refreshContactsDirectory, refreshProjectContacts]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'library') {
      void refreshOrgLibrary(false);
    } else if (stage === 'workspace' && route.view === 'project' && route.destination === 'project_library') {
      void refreshProjectLibrary(route.projectId, false);
    }
  }, [stage, route, refreshOrgLibrary, refreshProjectLibrary]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'project' && route.destination === 'overview') {
      void refreshProjectOverview(route.projectId);
    }
  }, [stage, route, refreshProjectOverview]);

  const handleAutosaveProjectAbout = async (projectId: string, projectName: string, nextHtml: string, baseRevision: number) => {
    setAboutSaveStatus('saving_local');
    setAboutStatusMessage(null);
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, aboutContent: nextHtml } : p))
    );

    if (desktopBridge) {
      await desktopBridge.saveLocalDraftAndEnqueueOp({
        recordKind: 'project_about',
        recordId: projectId,
        orgId: orgId ?? '11111111-1111-4111-8111-111111111111',
        projectId,
        title: projectName,
        content: nextHtml,
        baseRevision,
        dependsOn: []
      });
      setAboutSaveStatus('saved_local');
      setAboutStatusMessage('Saved locally (Desktop encrypted SQLite)');
      return;
    }

    await saveBrowserDraftAndEnqueueOp({
      id: projectId,
      projectId,
      recordKind: 'project_about',
      title: projectName,
      content: nextHtml,
      rowRevision: baseRevision
    });
    setAboutSaveStatus('saved_local');

    if (!isOffline) {
      setAboutSaveStatus('syncing');
      try {
        await syncWorkspaceState();
        const refreshed = await listBrowserDrafts();
        const hasConflict = refreshed.conflicts.some(
          (c) => c.recordKind === 'project_about' && c.recordId === projectId && c.status === 'open'
        );
        const hasQuarantine = refreshed.quarantine.some(
          (q) => q.recordKind === 'project_about' && q.recordId === projectId
        );
        if (hasConflict) {
          setAboutSaveStatus('conflict');
        } else if (hasQuarantine) {
          setAboutSaveStatus('held_revoked');
        } else {
          setAboutSaveStatus('synced');
        }
      } catch {
        setAboutSaveStatus('retryable_failure');
      }
    }
  };

  const handleCreateOrUpdateNoteLocalFirst = async (params: {
    id: string;
    projectId: string;
    title: string;
    content: string;
    categoryId: string | null;
    baseRevision: number;
  }): Promise<OverviewNoteItem | null> => {
    const trimmedTitle = params.title.trim();
    if (!trimmedTitle) return null;
    const catName =
      (overviewCategoriesByProj[params.projectId] ?? []).find((c) => c.id === params.categoryId)?.name ?? null;

    setNoteSaveStatus('saving_local');
    setNoteStatusMessage(null);

    if (desktopBridge) {
      await desktopBridge.saveLocalDraftAndEnqueueOp({
        recordKind: 'project_note',
        recordId: params.id,
        orgId: orgId ?? '11111111-1111-4111-8111-111111111111',
        projectId: params.projectId,
        title: trimmedTitle,
        content: params.content,
        categoryId: params.categoryId,
        baseRevision: params.baseRevision,
        dependsOn: []
      });
      setNoteSaveStatus('saved_local');
      setNoteStatusMessage('Saved locally (Desktop encrypted SQLite)');
      return {
        id: params.id,
        projectId: params.projectId,
        title: trimmedTitle,
        content: params.content,
        categoryId: params.categoryId,
        categoryName: catName,
        lifecycle: 'active',
        rowRevision: params.baseRevision,
        updatedAt: new Date().toISOString(),
        syncState: 'pending_local'
      };
    }

    const res = await saveBrowserDraftAndEnqueueOp({
      id: params.id,
      projectId: params.projectId,
      recordKind: 'project_note',
      title: trimmedTitle,
      content: params.content,
      categoryId: params.categoryId,
      categoryName: catName,
      rowRevision: params.baseRevision
    });
    setSavedDrafts((prev) => [res.record, ...prev.filter((d) => d.id !== res.record.id)]);
    setNoteSaveStatus('saved_local');

    let resultingRevision = params.baseRevision;
    let resultingSyncState: string = 'pending_local';

    if (!isOffline) {
      setNoteSaveStatus('syncing');
      try {
        await syncWorkspaceState();
        const refreshed = await listBrowserDrafts();
        const latestRec = refreshed.records.find(
          (r) => r.recordKind === 'project_note' && r.id === params.id
        );
        if (latestRec) {
          resultingRevision = latestRec.rowRevision;
          resultingSyncState = latestRec.syncState;
        }
        const hasConflict = refreshed.conflicts.some(
          (c) => c.recordKind === 'project_note' && c.recordId === params.id && c.status === 'open'
        );
        const hasQuarantine = refreshed.quarantine.some(
          (q) => q.recordKind === 'project_note' && q.recordId === params.id
        );
        if (hasConflict) {
          setNoteSaveStatus('conflict');
        } else if (hasQuarantine) {
          setNoteSaveStatus('held_revoked');
        } else {
          setNoteSaveStatus('synced');
        }
      } catch {
        setNoteSaveStatus('retryable_failure');
      }
    }

    return {
      id: params.id,
      projectId: params.projectId,
      title: trimmedTitle,
      content: params.content,
      categoryId: params.categoryId,
      categoryName: catName,
      lifecycle: 'active',
      rowRevision: resultingRevision,
      updatedAt: res.record.updatedAt,
      syncState: resultingSyncState
    };
  };

  const handleResolveBrowserConflict = async (
    conflict: BrowserConflictRecord,
    resolution: 'keep_authoritative' | 'apply_local'
  ) => {
    const deviceId = getBrowserDeviceId();
    const newOpId = crypto.randomUUID();
    const outcome = await webApiClient.resolveSyncConflict(conflict.conflictId, {
      resolution,
      newOpId,
      deviceId
    });
    if (!outcome.resolved) {
      throw new Error(outcome.result?.rejectionReason ?? 'This version can no longer be applied.');
    }
    await markBrowserConflictResolved(conflict.conflictId);
    await syncWorkspaceState();
  };

  const handleRetryQuarantinedItem = async (item: BrowserQuarantineRecord) => {
    setQuarantineError(null);
    try {
      const snap = await webApiClient.syncBootstrap();
      const projectAccessByProjectId: Record<string, 'none' | 'view' | 'edit' | 'full'> = Object.fromEntries(
        snap.projects.map((p) => [p.id, p.lifecycle === 'active' ? p.effectiveAccess : ('none' as const)])
      );
      await retryBrowserQuarantinedOpIfPermitted({
        opId: item.opId,
        orgLifecycle: snap.orgLifecycle,
        projectAccessByProjectId
      });
      await syncWorkspaceState();
    } catch (err) {
      setQuarantineError(err instanceof Error ? err.message : 'Held draft cannot be retried.');
    }
  };

  const handleDiscardQuarantinedItem = async (opId: string) => {
    setQuarantineError(null);
    await discardBrowserQuarantinedOp(opId);
    await hydrateFromBrowserStore();
  };

  const buildMyProjectsHierarchy = (): HierarchyNode[] => {
    const visibleProjects = projects.filter(
      (p) => (p.lifecycle ?? 'active') === 'active' && Boolean(p.personallyInvolved)
    );
    const nodes: HierarchyNode[] = [];
    for (const sec of sections) {
      const subNodes: HierarchyNode[] = [];
      for (const sub of subsections.filter((s) => s.sectionId === sec.id)) {
        const subProjects = visibleProjects
          .filter((p) => p.sectionId === sec.id && p.subsectionId === sub.id)
          .map((p) => ({ id: p.id, label: p.name, kind: 'project' as const }));
        if (subProjects.length > 0) {
          subNodes.push({
            id: sub.id,
            label: sub.name,
            kind: 'subsection',
            children: subProjects
          });
        }
      }
      const directSectionProjects = visibleProjects
        .filter((p) => p.sectionId === sec.id && !p.subsectionId)
        .map((p) => ({ id: p.id, label: p.name, kind: 'project' as const }));
      if (subNodes.length > 0 || directSectionProjects.length > 0) {
        nodes.push({
          id: sec.id,
          label: sec.name,
          kind: 'section',
          children: [...subNodes, ...directSectionProjects]
        });
      }
    }
    for (const p of visibleProjects.filter((proj) => !proj.sectionId)) {
      nodes.push({ id: p.id, label: p.name, kind: 'project' });
    }
    return nodes;
  };

  // Pre-Home surfaces (rendered BEFORE any authenticated workspace chrome or Org navigation!)
  const [layouts, setLayouts] = useState<LayoutStore['layouts']>({});
  const layoutCacheKey = accountIdState && orgId ? `cwos-layouts:${accountIdState}:${orgId}` : null;
  useEffect(() => {
    if (!layoutCacheKey || stage !== 'workspace') return;
    try { setLayouts(JSON.parse(localStorage.getItem(layoutCacheKey) ?? '{}') as LayoutStore['layouts']); } catch { setLayouts({}); }
    if (isOffline) return;
    void webApiClient.getLayouts().then((r) => {
      setLayouts(r.layouts);
      try { localStorage.setItem(layoutCacheKey, JSON.stringify(r.layouts)); } catch { /* optional cache */ }
    }, () => undefined);
  }, [layoutCacheKey, stage, isOffline]);
  const layoutStore = useMemo<LayoutStore>(() => ({
    layouts,
    save: (key, layout) => {
      const next = { ...layouts };
      if (layout) next[key] = layout;
      else delete next[key];
      setLayouts(next);
      try { if (layoutCacheKey) localStorage.setItem(layoutCacheKey, JSON.stringify(next)); } catch { /* optional cache */ }
      // The arrangement is already applied here. Other devices pick it up once this succeeds.
      void (layout ? webApiClient.saveLayout(key, layout) : webApiClient.resetLayout(key)).catch(() => undefined);
    }
  }), [layouts, layoutCacheKey]);

  const [askCapabilities, setAskCapabilities] = useState<Awaited<ReturnType<typeof webApiClient.getSearchCapabilities>>['attachments'] | null>(null);
  const [fileRequest, setFileRequest] = useState<WorkspaceFileRequest | null>(null);
  useEffect(() => {
    if (stage !== 'workspace' || isOffline) return;
    void webApiClient.getSearchCapabilities().then((r) => setAskCapabilities(r.attachments), () => undefined);
  }, [stage, isOffline, orgLifecycle]);
  const openPersonalProject = (projectId: string) => {
    setActivePinId(null);
    setRoute({
      view: 'project',
      projectId,
      origin: 'my_work',
      destination: 'work_space',
      dashboardOpen: false
    });
  };

  const onboarding = useOnboarding(stage === 'workspace' ? accountIdState : null, !isOffline);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideSteps = guideStepsFor({ role, readOnly: orgLifecycle === 'restricted' });
  const openGuideStep = (step: number) => {
    const destination = guideSteps[Math.min(step, guideSteps.length - 1)]!.destination;
    const firstProject = projects.find((p) => (p.lifecycle ?? 'active') === 'active');
    setAskOpen(false);
    setActivePinId(null);
    setGuideOpen(true);
    if (destination === 'storage') setRoute({ view: 'org_settings', tab: 'connections' });
    else if (destination === 'projects' || (destination === 'work_space' && !firstProject)) setRoute({ view: 'projects_browser' });
    else if (destination === 'work_space') openPersonalProject(firstProject!.id);
    else if (destination === 'tasks') setRoute({ view: 'my_work', section: 'tasks' });
    else setRoute({ view: destination });
  };
  const restartGuide = () => {
    onboarding.update({ enabled: true, guide: 'active', step: 0, tipsSeen: [] });
    openGuideStep(0);
  };
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  const endGuide = (guide: 'skipped' | 'done') => {
    onboarding.update({ guide });
    setGuideOpen(false);
  };
  const homeGuideSlot = (
    <HomeGuideSlot
      onboarding={onboarding.state}
      guideOpen={guideOpen}
      stepCount={guideSteps.length}
      canCreateFirstProject={role !== 'member' && orgLifecycle === 'active' && !isOffline && listState('projects') === 'ready' && projects.length === 0}
      onStart={() => { onboarding.update({ guide: 'active', step: 0 }); openGuideStep(0); }}
      onContinue={() => openGuideStep(onboarding.state?.step ?? 0)}
      onSkip={() => endGuide('skipped')}
      onCreateFirstProject={() => { setRoute({ view: 'projects_browser' }); openNewProjectDialog(); }}
    />
  );

  // A tip belongs to the page that is open. It is done once closed, or once the person moves on.
  const tipPage = route.view === 'my_work' ? route.section
    : route.view === 'projects_browser' ? 'projects'
    : route.view === 'project' ? (route.destination === 'work_space' && !route.dashboardOpen ? 'work_space' : '')
    : route.view;
  const tipsSeen = onboarding.state?.tipsSeen ?? [];
  const tipKey = onboarding.state?.enabled && !guideOpen && !askOpen && tipPage in PAGE_TIPS && !tipsSeen.includes(tipPage) ? tipPage : null;
  const closeTip = (key: string) => { if (!tipsSeen.includes(key)) onboarding.update({ tipsSeen: [...tipsSeen, key] }); };
  const shownTip = useRef<string | null>(null);
  useEffect(() => {
    if (shownTip.current && shownTip.current !== tipPage) { closeTip(shownTip.current); shownTip.current = null; }
    if (tipKey) shownTip.current = tipKey;
  });

  if (stage !== 'workspace') {
    if (stage === 'loading') {
      return <BrandedBootstrapLoader stageText={bootstrapStageText} />;
    }
    return (
      <PreHomeShell isOffline={isOffline}>
        {stage === 'entry' ? (
          <AuthEntryView
            mode={authMode}
            email={entryEmail}
            onEmailChange={setEntryEmail}
            onSwitchMode={(nextMode) => {
              setAuthError(null);
              setAuthMode(nextMode);
            }}
            onProviderContinue={(method) => void handleProviderAuth(method)}
            onSubmitEmailSignIn={handleEmailSignIn}
            onSubmitEmailSignUp={handleEmailSignUp}
            onForgotPassword={() => {
              setForgotAckMessage(null);
              setRecoveryError(null);
              setStage('forgot_password');
            }}
            onCancelPendingBrowserAuth={
              desktopBridge
                ? () => {
                    void desktopBridge.cancelDesktopAuth().finally(() => setAwaitingBrowserAuth(false));
                  }
                : undefined
            }
            awaitingBrowserAuth={awaitingBrowserAuth}
            submitting={submitting}
            isOffline={isOffline}
            hasPreservedInvite={Boolean(pendingInviteToken)}
            hasPreservedDeepLink={Boolean(pendingDeepLink)}
            errorMessage={authError}
            terms={entryTerms}
          />
        ) : stage === 'terms_required' ? (
          <TermsAcceptanceView
            canonicalEmail={bootstrap?.account.canonicalEmail ?? userEmail}
            terms={bootstrap?.terms}
            submitting={submitting}
            isOffline={isOffline}
            errorMessage={authError}
            onAccept={handleAcceptTerms}
            onDecline={handleSignOut}
          />
        ) : stage === 'forgot_password' || stage === 'reset_password' ? (
          <PasswordRecoveryView
            mode={stage === 'forgot_password' ? 'forgot' : 'reset'}
            initialEmail={entryEmail}
            resetTokenInvalid={resetInvalid}
            acknowledgedMessage={forgotAckMessage}
            errorMessage={recoveryError}
            submitting={submitting}
            isOffline={isOffline}
            onRequestReset={async (email) => {
              setSubmitting(true);
              setRecoveryError(null);
              try {
                const res = await webApiClient.forgotPassword({ email });
                setForgotAckMessage(res.message);
              } catch (err) {
                setRecoveryError(err instanceof Error ? err.message : 'Unable to submit request.');
              } finally {
                setSubmitting(false);
              }
            }}
            onSubmitNewPassword={async (newPassword) => {
              if (!resetToken) {
                setResetInvalid(true);
                return;
              }
              setSubmitting(true);
              setRecoveryError(null);
              try {
                await webApiClient.resetPassword({ token: resetToken, newPassword });
                setResetToken(null);
                setAuthError(null);
                setStage('entry');
              } catch (err) {
                if (err instanceof ApiClientError && err.code === 'PRECONDITION_FAILED') {
                  setResetInvalid(true);
                } else {
                  setRecoveryError(err instanceof Error ? err.message : 'Unable to reset password.');
                }
              } finally {
                setSubmitting(false);
              }
            }}
            onBackToSignIn={() => {
              setResetInvalid(false);
              setStage('entry');
            }}
          />
        ) : stage === 'identity_collision' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="identity-collision-view">
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Sign in with your existing method</h1>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              An existing account uses a different trusted sign-in method for this email address. Additional sign-in methods are never linked automatically — sign in with your existing method first, then intentionally connect new sign-in methods inside Account &amp; Security.
            </p>
            <Button variant="primary" onClick={() => setStage('entry')}>
              Return to Sign in
            </Button>
          </div>
        ) : stage === 'verification_required' ? (
          <EmailVerificationView
            canonicalEmail={bootstrap?.account.canonicalEmail ?? entryEmail}
            expiredOrInvalid={verificationExpiredInvalid}
            statusMessage={verificationMessage}
            devVerificationCode={bootstrap?.devVerificationHint?.code ?? null}
            submitting={submitting}
            isOffline={isOffline}
            onResend={async () => {
              setSubmitting(true);
              try {
                const res = await webApiClient.resendVerification({
                  email: bootstrap?.account.canonicalEmail ?? (entryEmail || undefined)
                });
                const fresh = await webApiClient.getBootstrap(pendingDeepLink ?? undefined).catch(() => null);
                if (fresh) setBootstrap(fresh);
                setVerificationExpiredInvalid(null);
                setVerificationMessage(res.message);
              } finally {
                setSubmitting(false);
              }
            }}
            onRecheck={async () => {
              setSubmitting(true);
              try {
                const fresh = await webApiClient.getBootstrap(pendingDeepLink ?? undefined);
                if (fresh.account.emailVerified) {
                  setVerificationExpiredInvalid(null);
                  setVerificationMessage(null);
                  await applyBootstrap(fresh);
                } else {
                  setVerificationMessage('Verification has not completed yet. Check your inbox and try again.');
                }
              } catch {
                setStage('entry');
              } finally {
                setSubmitting(false);
              }
            }}
            onSubmitToken={async (token) => {
              setSubmitting(true);
              try {
                const res = await webApiClient.verifyEmail({ token });
                setVerificationMessage(res.message);
                if (res.verified) {
                  setVerificationExpiredInvalid(null);
                  const fresh = await webApiClient.getBootstrap(pendingDeepLink ?? undefined);
                  await applyBootstrap(fresh);
                } else {
                  setVerificationExpiredInvalid(res.status === 'expired' ? 'expired' : 'invalid');
                }
              } finally {
                setSubmitting(false);
              }
            }}
            onSignOut={handleSignOut}
          />
        ) : stage === 'invitation' && invitationLookup ? (
          <InvitationAcceptanceView
            status={invitationLookup.status}
            orgName={invitationLookup.orgName}
            invitedEmail={invitationLookup.invitedEmail}
            signedInEmail={invitationLookup.signedInEmail}
            message={invitationLookup.message}
            submitting={submitting}
            isOffline={isOffline}
            onAccept={
              invitationLookup.status === 'eligible' && pendingInviteToken
                ? () => handleAcceptInvite({ token: pendingInviteToken })
                : undefined
            }
            onSwitchAccount={async () => {
              await handleSignOut(pendingInviteToken ?? undefined);
            }}
            onSignIn={() => {
              setAuthMode('signin');
              setStage('entry');
            }}
            onSignUp={() => {
              setAuthMode('signup');
              setStage('entry');
            }}
            onContinueHome={async () => {
              setPendingInviteToken(null);
              window.history.replaceState(null, '', '/');
              try {
                const fresh = await webApiClient.getBootstrap(pendingDeepLink ?? undefined);
                await applyBootstrap(fresh, null);
              } catch {
                setStage('entry');
              }
            }}
          />
        ) : stage === 'org_pending_deletion_recovery' ? (
          <PendingDeletion
            orgId={orgId!}
            orgName={orgName ?? 'This Organisation'}
            onRecovered={reloadAuthority}
            onExport={() => setExportTarget({ scope: 'organisation', label: orgName ?? 'Organisation' })}
            onSignOut={() => void handleSignOut()}
          />
        ) : stage === 'org_pending_deletion_blocked' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="org-pending-deletion-blocked">
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Workspace unavailable</h1>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              This Organisation is pending deletion and cannot be opened. Contact your Organisation Primary Owner or sign out.
            </p>
            <Button variant="secondary" onClick={() => void handleSignOut()}>
              Sign out
            </Button>
          </div>
        ) : stage === 'deep_link_unavailable' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="deep-link-unavailable-view">
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Destination unavailable</h1>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              {deepLinkMessage ?? 'This item is unavailable or you no longer have access.'}
            </p>
            <Button
              variant="primary"
              data-testid="deeplink-go-home-btn"
              onClick={() => {
                setPendingDeepLink(null);
                window.history.replaceState(null, '', '/');
                setStage('loading');
                void webApiClient.getBootstrap().then(data => applyBootstrap(data, null)).catch(() => setStage('entry'));
              }}
            >
              Go to Home
            </Button>
          </div>
        ) : (
          <CreateOrganisationView
            canonicalEmail={bootstrap?.account.canonicalEmail ?? userEmail}
            pendingInvitations={
              (bootstrap?.pendingInvitations ?? []).map((p): PreHomePendingInviteItem => ({
                invitationId: p.invitationId,
                orgId: p.orgId,
                orgName: p.orgName,
                invitedEmail: p.invitedEmail,
                expiresAt: p.expiresAt
              }))
            }
            orgName={createOrgName}
            onOrgNameChange={setCreateOrgName}
            onCreateOrganisation={handleCreateOrganisation}
            onAcceptPendingInvite={(inv) =>
              handleAcceptInvite({ orgId: inv.orgId, inviteId: inv.invitationId })
            }
            onSignOut={handleSignOut}
            submitting={submitting}
            isOffline={isOffline}
            errorMessage={createOrgError}
          />
        )}
      <ExportDialog target={exportTarget} onClose={() => setExportTarget(null)} />
      </PreHomeShell>
    );
  }

  const activeTopNav =
    route.view === 'home'
      ? 'home'
      : route.view === 'my_work' || route.view === 'chat' || (route.view === 'project' && route.origin === 'my_work')
        ? 'my_work'
        : route.view === 'projects_browser' || route.view === 'project'
          ? 'projects'
          : route.view === 'library'
            ? 'library'
            : route.view === 'people'
              ? 'people'
              : route.view === 'contacts'
                ? 'contacts'
                : route.view === 'org_settings'
                  ? 'org_settings'
                  : undefined;

  const composerAttachments: ComposerAttachments | null = askCapabilities && {
    ...askCapabilities,
    enabled: askCapabilities.enabled && !isOffline,
    reason: isOffline ? 'Connect to attach files.' : askCapabilities.reason,
    pickFromWorkspace: desktopBridge && orgId
      ? (source) => new Promise<ComposerFile[]>((resolve, reject) => setFileRequest({ resolve, reject, source }))
      : undefined,
    submit: (query, files) => submitQuery(query, files)
  };

  const isDashboard = route.view === 'project' && route.dashboardOpen;
  const activeProjectRecord =
    route.view === 'project' ? projects.find((p) => p.id === route.projectId) : undefined;
  const currentProjectId = route.view === 'project' ? route.projectId : undefined;
  const conversation = (
    <WorkspaceConversation
      key={scopeKey}
      activeThread={activeThread}
      threads={scopeThreads}
      projectId={currentProjectId}
      offline={isOffline}
      restricted={orgLifecycle === 'restricted'}
      backLabel={formatOriginBackLabel(route, activeProjectRecord?.name)}
      onBack={() => {
        activeSearchControllerRef.current?.abort();
        setAskOpen(false);
      }}
      onCancelTurn={() => activeSearchControllerRef.current?.abort()}
      onRetryTurn={(threadId, turn) => {
        const files = turnFiles.current.get(turn.id);
        if (turn.fileNames?.length && !files) {
          updateTurnInScope(scopeKey, threadId, turn.id, (t) => ({ ...t, status: 'error', errorMessage: 'Attach the files again and ask once more.' }));
          return;
        }
        updateTurnInScope(scopeKey, threadId, turn.id, (t) => ({ ...t, status: 'loading', errorMessage: undefined }));
        void runSearchForTurn({
          targetScopeKey: scopeKey,
          threadId,
          turnId: turn.id,
          query: turn.query,
          projectId: currentProjectId,
          askRequested: turn.askRequested,
          files
        });
      }}
      onNew={() => {
        setActiveThreadIdByScope((prev) => ({ ...prev, [scopeKey]: null }));
        setAskOpen(true);
      }}
      onResumeThread={(threadId) => {
        setActiveThreadIdByScope((prev) => ({ ...prev, [scopeKey]: threadId }));
        setAskOpen(true);
      }}
      onRenameThread={(threadId, nextTitle) => {
        setThreadsByScope((prev) => ({
          ...prev,
          [scopeKey]: (prev[scopeKey] ?? []).map((t) =>
            t.id === threadId ? { ...t, title: nextTitle } : t
          )
        }));
      }}
      onDeleteThread={(threadId) => {
        void conversations.remove(threadId);
        setThreadsByScope((prev) => {
          const remaining = (prev[scopeKey] ?? []).filter((t) => t.id !== threadId);
          return { ...prev, [scopeKey]: remaining };
        });
        setActiveThreadIdByScope((prev) => ({
          ...prev,
          [scopeKey]: prev[scopeKey] === threadId ? null : prev[scopeKey] ?? null
        }));
      }}
      onAskTurnAi={(threadId, turnId, query, scopeProjectId) => {
        updateTurnInScope(scopeKey, threadId, turnId, (t) => ({
          ...t,
          askRequested: true,
          status: 'loading'
        }));
        void runSearchForTurn({
          targetScopeKey: scopeKey,
          threadId,
          turnId,
          query,
          projectId: scopeProjectId,
          askRequested: true
        });
      }}
      onOpenSource={openSearchResult}
      onSubmit={submitQuery}
    />
  );

  const handleOpenNotificationTarget = (notice: ConsolidatedNotice) => {
    setNotificationsOpen(false);
    if (notice.targetKind === 'task' && notice.targetId) {
      openTask(notice.targetId, notice.projectId);
      return;
    }
    if (notice.targetKind === 'chat_conversation' && notice.targetId) {
      setRoute({ view: 'chat', conversationId: notice.targetId });
      return;
    }
    if (notice.targetKind === 'my_work_tasks') {
      setRoute({ view: 'my_work', section: 'tasks' });
      return;
    }
    if (notice.targetKind === 'schedule_item' && notice.targetId) {
      const itemId = notice.targetId;
      webApiClient.getScheduleItem(itemId).then(({ item }) => {
        const inProject = item.projectId && projects.some((p) => p.id === item.projectId) ? item.projectId : null;
        if (item.itemKind === 'meeting') openMeeting(itemId, inProject);
        else openScheduleItem(itemId, inProject);
      }, () => {
        setDeepLinkMessage('This item is unavailable or you no longer have access.');
        setStage('deep_link_unavailable');
      });
      return;
    }
    if (notice.targetKind === 'ownership_governance_request') {
      setRoute({ view: 'profile', tab: 'security' });
      return;
    }
    if (notice.targetKind === 'reminder') {
      setScheduleTab('reminders');
      setRoute({ view: 'my_work', section: 'schedule' });
      return;
    }
    if (notice.projectId) {
      if (!projects.some((p) => p.id === notice.projectId)) {
        setDeepLinkMessage('This item is unavailable or you no longer have access.');
        setStage('deep_link_unavailable');
        return;
      }
      setRoute({
        view: 'project',
        origin: 'projects',
        projectId: notice.projectId,
        destination: 'work_space',
        dashboardOpen: false
      });
      return;
    }
    if (notice.targetKind === 'org_team' || notice.targetKind === 'membership') {
      setRoute({ view: 'people' });
      return;
    }
    if (notice.targetKind === 'subscription' || notice.targetKind === 'billing') {
      if (role === 'admin' || role === 'owner') {
        setRoute({ view: 'org_settings', tab: 'billing' });
      }
    }
  };

  const notificationList = (compact: boolean) => (
    <Notifications
      notices={consolidatedNotices}
      offline={isOffline}
      onRead={async (id) => {
        await webApiClient.markNotificationRead(id);
        setConsolidatedNotices(
          (prev) =>
            prev?.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)) ?? null
        );
      }}
      onMarkAllRead={async () => {
        await webApiClient.markAllNotificationsRead();
        const nowIso = new Date().toISOString();
        setConsolidatedNotices((prev) => prev?.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })) ?? null);
      }}
      onClearRead={async () => {
        await webApiClient.clearReadNotifications();
        setConsolidatedNotices((prev) => prev?.filter((n) => !n.readAt) ?? null);
      }}
      onOpenTarget={handleOpenNotificationTarget}
      onViewAll={compact ? () => setRoute({ view: 'notifications' }) : undefined}
    />
  );

  const quarantineNotice = quarantinedItems.length > 0 ? (
    <div
      data-testid="held-quarantine-notice"
      style={{
        padding: '10px 12px',
        borderRadius: 'var(--cw-radius-md)',
        border: '1px solid var(--cw-border-strong)',
        fontSize: '12px',
        color: 'var(--cw-text-secondary)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--cw-space-2)'
      }}
    >
      <strong>{quarantinedItems.length} offline edit(s) held in isolated quarantine</strong>
      {quarantinedItems.map((q) => (
        <div key={q.opId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
          <span>
            {q.recordKind}: {q.reason}
          </span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <Button
              size="sm"
              variant="secondary"
              data-testid={`quarantine-retry-${q.opId}`}
              onClick={() => void handleRetryQuarantinedItem(q)}
            >
              Retry if permitted
            </Button>
            <Button
              size="sm"
              variant="ghost"
              data-testid={`quarantine-discard-${q.opId}`}
              onClick={() => void handleDiscardQuarantinedItem(q.opId)}
            >
              Discard
            </Button>
          </div>
        </div>
      ))}
      {quarantineError ? (
        <span data-testid="quarantine-error-msg" style={{ color: 'var(--cw-danger)' }}>
          {quarantineError}
        </span>
      ) : null}
    </div>
  ) : null;
  const renderMainNonHomeContent = () => {
    if (route.view === 'project') {
      const currentProj = projects.find((p) => p.id === route.projectId);
      if (!currentProj || currentProj.lifecycle === 'trashed') {
        return (
          <>
            <ContextualState
              kind="unavailable"
              headingLevel={1}
              title="Destination unavailable"
              message="This destination is unavailable or you no longer have access."
              action={
                <Button variant="secondary" size="sm" onClick={() => setRoute({ view: 'projects_browser' })}>
                  Back to Projects
                </Button>
              }
            />
            {quarantineNotice}
          </>
        );
      }
    }
    if (route.view === 'org_settings' && role === 'member') {
      return (
        <ContextualState
          kind="unavailable"
          headingLevel={1}
          title="Destination unavailable"
          message="This destination is unavailable for your current access."
          action={
            <Button variant="secondary" size="sm" onClick={() => setRoute({ view: 'home' })}>
              Go to Home
            </Button>
          }
        />
      );
    }
    if (askOpen && !isDashboard) return conversation;
    switch (route.view) {
      case 'notifications': return notificationList(false);
      case 'my_work':
        if (route.section === 'my_projects') {
          return (
            <ProjectsBrowserView
              mode="my_projects"
              loadState={listState('projects')}
              projects={projects}
              sections={sections}
              subsections={subsections}
              canCreateProject={false}
              canManageHierarchy={false}
              readOnlyOrg={orgLifecycle === 'restricted'}
              isOffline={isOffline}
              expandedSections={expandedHierarchySections}
              onToggleSection={(sectionId) =>
                setExpandedHierarchySections((prev) => ({
                  ...prev,
                  [sectionId]: !(prev[sectionId] ?? true)
                }))
              }
              expandedSubsections={expandedHierarchySubsections}
              onToggleSubsection={(subsectionId) =>
                setExpandedHierarchySubsections((prev) => ({
                  ...prev,
                  [subsectionId]: !(prev[subsectionId] ?? true)
                }))
              }
              onOpenProject={openPersonalProject}
              pinnedProjectIds={pinnedProjectIds}
              onTogglePinProject={(projectId, projectName, currentlyPinned) =>
                handleToggleQuickAccessPin({
                  targetKind: 'project',
                  targetId: projectId,
                  projectId,
                  label: projectName,
                  currentlyPinned
                })
              }
              onMoveProject={(projectId, sectionId, subsectionId, expectedHierarchyRevision) =>
                webApiClient
                  .moveProjectHierarchy(projectId, {
                    sectionId,
                    subsectionId,
                    expectedHierarchyRevision
                  })
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Move failed');
                  })
              }
              onArchiveProject={(projectId) => setArchiveTargetId(projectId)}
              onExportProject={(projectId, label) => setExportTarget({ scope: 'project', projectId, label })}
              onCopyProjectLink={copyProjectLink}
              onAddProjectToBoard={(projectId, label) => setBoardRecord({ targetKind: 'project', targetId: projectId, label, projectId })}
              onTrashProject={(projectId) =>
                webApiClient
                  .trashProject(projectId)
                  .then(async () => {
                    await Promise.all([syncWorkspaceState(), refreshQuickAccessPins()]);
                  })
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Delete failed');
                  })
              }
            />
          );
        }
        if (route.section === 'tasks') {
          return renderTasks('my_work');
        }
        if (route.section === 'schedule') {
          return renderScheduleWorkspace('my_work');
        }
        if (route.section === 'meetings') {
          return renderMeetingsWorkspace('my_work');
        }
        return activeVisualBoard ? (
          <VisualBoardStudio
            workspace={activeVisualBoard}
            allBoards={visualBoards}
            orgMembers={boardOrgMembers}
            isRestricted={orgLifecycle === 'restricted' || isOffline}
            preferenceScopeKey={`${accountIdState ?? 'anon'}:${orgId ?? 'none'}`}
            focusItemId={focusBoardItemId}
            onBackToBoardsHome={() => {
              void openVisualBoard(null);
              void refreshPersonalBoards();
            }}
            onOpenBoard={(boardId) => void openVisualBoard(boardId)}
            onUpdateBoardMeta={async (boardId, patch) => {
              const updated = await webApiClient.updateVisualBoardMeta(boardId, patch);
              setActiveVisualBoard(updated);
              await refreshPersonalBoards();
            }}
            onDuplicateBoard={async (boardId) => {
              await webApiClient.duplicatePersonalBoard(boardId);
              await refreshPersonalBoards();
            }}
            onDeleteBoard={async (boardId) => {
              await webApiClient.deletePersonalBoard(boardId);
              setActiveVisualBoard(null);
              await refreshPersonalBoards();
            }}
            onCreateItem={(boardId, input) => webApiClient.createVisualBoardItem(boardId, input)}
            onUpdateItem={async (boardId, itemId, patch) => {
              await webApiClient.updateVisualBoardItem(boardId, itemId, patch);
            }}
            onBatchUpdateItems={async (boardId, updates) => {
              await webApiClient.batchUpdateVisualBoardItems(boardId, updates);
            }}
            onDeleteItem={async (boardId, itemId) => {
              await webApiClient.deleteVisualBoardItem(boardId, itemId);
            }}
            onMoveItemsToBoard={async (boardId, targetBoardId, itemIds) => {
              await webApiClient.moveVisualBoardItemsToBoard(boardId, targetBoardId, itemIds);
              await refreshPersonalBoards();
            }}
            onCreateConnector={(boardId, input) => webApiClient.createVisualBoardConnector(boardId, input)}
            onUpdateConnector={async (boardId, connectorId, patch) => {
              await webApiClient.updateVisualBoardConnector(boardId, connectorId, patch);
            }}
            onDeleteConnector={async (boardId, connectorId) => {
              await webApiClient.deleteVisualBoardConnector(boardId, connectorId);
            }}
            onUpsertShare={async (boardId, targetAccountId, accessLevel) => {
              const updated = await webApiClient.upsertVisualBoardShare(boardId, targetAccountId, accessLevel);
              setActiveVisualBoard(updated);
              await refreshPersonalBoards();
            }}
            onRemoveShare={async (boardId, targetAccountId) => {
              const updated = await webApiClient.removeVisualBoardShare(boardId, targetAccountId);
              setActiveVisualBoard(updated);
              await refreshPersonalBoards();
            }}
            onCreateComment={async (boardId, body) => {
              const updated = await webApiClient.createVisualBoardComment(boardId, body);
              setActiveVisualBoard(updated);
            }}
            onToggleCommentReaction={async (boardId, commentId, emoji) => {
              const updated = await webApiClient.toggleVisualBoardCommentReaction(boardId, commentId, emoji);
              setActiveVisualBoard(updated);
            }}
            onSaveAsTemplate={async (boardId, input) => {
              await webApiClient.saveVisualBoardAsTemplate(boardId, input);
              await refreshPersonalBoards();
            }}
            onBrowseCwosRecords={async (params) => {
              const res = await webApiClient.browseBoardPickerItems(params);
              return res.items;
            }}
            onPickNativeFile={
              desktopBridge && orgId
                ? async () => {
                    const picked = await desktopBridge.selectSourceFiles(orgId);
                    const first = picked.tickets?.[0];
                    if (picked.cancelled || !first) return null;
                    return {
                      fileName: first.label,
                      sourcePath: first.label
                    };
                  }
                : undefined
            }
            onPickNativeFolder={
              desktopBridge && orgId
                ? async () => {
                    const picked = await desktopBridge.selectSourceFolder(orgId);
                    if (picked.cancelled) return null;
                    return {
                      folderName: picked.label,
                      sourcePath: picked.label
                    };
                  }
                : undefined
            }
            onOpenFileRef={(item) => {
              const sid = typeof item.payload.sourceIdentityId === 'string' ? item.payload.sourceIdentityId : null;
              const ctx = item.sourceProjectId ?? orgId;
              if (desktopBridge && sid && ctx) {
                void desktopBridge.openVerifiedSource({ sourceIdentityId: sid, contextId: ctx });
              } else if (item.sourceProjectId) {
                setRoute({ view: 'project', origin: 'my_work', projectId: item.sourceProjectId, destination: 'work_space', dashboardOpen: false });
              }
            }}
            onRevealFileRef={(item) => {
              const sid = typeof item.payload.sourceIdentityId === 'string' ? item.payload.sourceIdentityId : null;
              const ctx = item.sourceProjectId ?? orgId;
              if (desktopBridge && sid && ctx) {
                void desktopBridge.showInFolder({ sourceIdentityId: sid, contextId: ctx });
              }
            }}
            onConvertTodoToTask={async (title) => {
              const res = await webApiClient.createTask({
                title,
                status: 'not_started',
                priority: 'medium'
              });
              return { taskId: res.task.id };
            }}
            onOpenCwosRecord={(item) => {
              const kind = item.sourceTargetKind;
              const targetId = item.sourceTargetId;
              const projId = item.sourceProjectId;
              if (kind === 'project' && targetId) {
                openPersonalProject(targetId);
              } else if (kind === 'project_note' && projId) {
                setRoute({ view: 'project', origin: 'my_work', projectId: projId, destination: 'overview', dashboardOpen: false });
              } else if (kind === 'task' && targetId) {
                openTask(targetId, projId);
              } else if (kind === 'meeting' && targetId) {
                openMeeting(targetId, projId);
              } else if (kind === 'schedule_event' && targetId) {
                openScheduleItem(targetId, projId);
              } else if (kind === 'member' || kind === 'team') {
                setRoute({ view: 'people' });
              } else if (kind === 'contact_person' || kind === 'contact_company') {
                setRoute({ view: 'contacts' });
              } else if (kind && targetId) {
                void handleOpenQuickAccessItem({ id: '', targetKind: kind, targetId, projectId: projId, label: '' });
              }
            }}
          />
        ) : (
          <VisualBoardsHome
            loadState={listState('boards')}
            onReload={() => reloadList('boards', refreshPersonalBoards)}
            boards={visualBoards}
            templates={boardTemplates}
            isRestricted={orgLifecycle === 'restricted' || isOffline}
            onOpenBoard={(boardId, itemId) => void openVisualBoard(boardId, itemId ?? null)}
            onCreateBlankBoard={async (name, description) => {
              const created = await webApiClient.createPersonalBoard({ name, description });
              await refreshPersonalBoards();
              await openVisualBoard(created.board.id);
            }}
            onInstantiateTemplate={async (templateId, name) => {
              const ws = await webApiClient.instantiateBoardTemplate({ templateId, name });
              await refreshPersonalBoards();
              setActiveVisualBoard(ws);
            }}
            onDuplicateBoard={async (boardId) => {
              await webApiClient.duplicatePersonalBoard(boardId);
              await refreshPersonalBoards();
            }}
            onDeleteBoard={async (boardId) => {
              await webApiClient.deletePersonalBoard(boardId);
              await refreshPersonalBoards();
            }}
            onRestoreBoard={async (boardId) => {
              await webApiClient.restorePersonalBoard(boardId);
              await refreshPersonalBoards();
            }}
            onLoadTrashedBoards={async () => {
              const res = await webApiClient.listTrashedBoards();
              return res.boards;
            }}
            onSearchBoards={async (q) => {
              const res = await webApiClient.searchVisualBoards(q);
              return res.results;
            }}
            onReorderBoards={async (boardIds) => {
              await webApiClient.reorderPersonalBoards(boardIds);
              await refreshPersonalBoards();
            }}
          />
        );

      case 'projects_browser':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
            {projectActionError ? (
              <div
                role="alert"
                style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-status-danger-border)',
                  background: 'var(--cw-status-danger-bg)',
                  color: 'var(--cw-status-danger-text)',
                  fontSize: '13px'
                }}
              >
                {projectActionError}
              </div>
            ) : null}
            <ProjectsBrowserView
              mode="global"
              loadState={listState('projects')}
              projects={projects}
              sections={sections}
              subsections={subsections}
              lifecycleFilter={projectsLifecycleFilter}
              onChangeLifecycleFilter={setProjectsLifecycleFilter}
              canCreateProject={orgLifecycle !== 'restricted'}
              canManageHierarchy={(role === 'admin' || role === 'owner') && !isOffline}
              readOnlyOrg={orgLifecycle === 'restricted' || isOffline}
              isOffline={isOffline}
              expandedSections={expandedHierarchySections}
              onToggleSection={(sectionId) =>
                setExpandedHierarchySections((prev) => ({
                  ...prev,
                  [sectionId]: !(prev[sectionId] ?? true)
                }))
              }
              expandedSubsections={expandedHierarchySubsections}
              onToggleSubsection={(subsectionId) =>
                setExpandedHierarchySubsections((prev) => ({
                  ...prev,
                  [subsectionId]: !(prev[subsectionId] ?? true)
                }))
              }
              onOpenNewProject={openNewProjectDialog}
              pinnedProjectIds={pinnedProjectIds}
              onTogglePinProject={(projectId, projectName, currentlyPinned) =>
                handleToggleQuickAccessPin({
                  targetKind: 'project',
                  targetId: projectId,
                  projectId,
                  label: projectName,
                  currentlyPinned
                })
              }
              onOpenProject={(projectId) =>
                setRoute({
                  view: 'project',
                  origin: 'projects',
                  projectId,
                  destination: 'work_space',
                  dashboardOpen: false
                })
              }
              onCreateSection={(name) =>
                webApiClient
                  .createProjectSection(name)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to create Section');
                  })
              }
              onRenameSection={(sectionId, name, expectedRevision) =>
                webApiClient
                  .updateProjectSection(sectionId, { name, expectedRevision })
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to rename Section');
                  })
              }
              onDeleteSection={(sectionId) =>
                webApiClient
                  .deleteProjectSection(sectionId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to remove Section');
                  })
              }
              onCreateSubsection={(sectionId, name) =>
                webApiClient
                  .createProjectSubsection(sectionId, name)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to create Subsection');
                  })
              }
              onRenameSubsection={(subsectionId, name, expectedRevision) =>
                webApiClient
                  .updateProjectSubsection(subsectionId, { name, expectedRevision })
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to rename Subsection');
                  })
              }
              onDeleteSubsection={(subsectionId) =>
                webApiClient
                  .deleteProjectSubsection(subsectionId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to remove Subsection');
                  })
              }
              onReorderHierarchy={(payload) =>
                webApiClient
                  .reorderProjectHierarchy(payload)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to reorder hierarchy');
                  })
              }
              onMoveProject={(projectId, sectionId, subsectionId, expectedHierarchyRevision) =>
                webApiClient
                  .moveProjectHierarchy(projectId, {
                    sectionId,
                    subsectionId,
                    expectedHierarchyRevision
                  })
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to move Project');
                  })
              }
              onArchiveProject={(projectId) => setArchiveTargetId(projectId)}
              onExportProject={(projectId, label) => setExportTarget({ scope: 'project', projectId, label })}
              onCopyProjectLink={copyProjectLink}
              onAddProjectToBoard={(projectId, label) => setBoardRecord({ targetKind: 'project', targetId: projectId, label, projectId })}
              onTrashProject={(projectId) =>
                webApiClient
                  .trashProject(projectId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to delete Project');
                  })
              }
              onRestoreProject={(projectId) =>
                webApiClient
                  .restoreProject(projectId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to restore Project');
                  })
              }
            />
          </div>
        );

      case 'project': {
        const proj = projects.find((p) => p.id === route.projectId)!;
        const isArchivedProject = proj.lifecycle === 'archived';
        return (
          <ProjectShell
            projectName={proj.name}
            activeDestination={route.destination}
            dashboardOpen={route.dashboardOpen}
            actions={[
              ...(orgLifecycle === 'active' && !isOffline ? [{ id: 'board', label: 'Add to Board', onSelect: () => setBoardRecord({ targetKind: 'project', targetId: proj.id, label: proj.name, projectId: proj.id }) }] : []),
              { id: 'copy-link', label: 'Copy link', onSelect: () => copyProjectLink(proj.id) },
              ...(proj.effectiveAccess === 'full' && !isOffline ? [{ id: 'export', label: 'Export Project Data', onSelect: () => setExportTarget({ scope: 'project', projectId: proj.id, label: proj.name }) }] : [])
            ]}
            onOpenDashboard={() => setRoute({ ...route, dashboardOpen: true })}
            onCloseDashboard={() => setRoute({ ...route, dashboardOpen: false })}
            onSelectDestination={(dest) => {
              setTemporaryDashboardFilter(null);
              setRoute({ ...route, destination: dest });
            }}
            onSubmitProjectAskSearch={submitQuery}
            workSpaceSummary={workSpaceDashboardSummary}
            onDrillDownWorkSpaceFilter={(filter) => {
              setTemporaryDashboardFilter(filter);
              setRoute({ ...route, dashboardOpen: false, destination: 'work_space' });
            }}
            dashboardContent={
              askOpen ? (
                conversation
              ) : !projectDashboardData || projectDashboardData.projectId !== proj.id ? (
                <div role="status" data-testid="project-dashboard-status" style={{ color: 'var(--cw-text-secondary)', fontSize: '13px' }}>
                  {projectDashboardError ?? (isOffline ? 'Dashboard is unavailable offline until it has loaded once on this device.' : (
                    <LoadingRows label="Loading Dashboard" columns={2} rowHeight={56} />
                  ))}
                </div>
              ) : (
                <ProjectDashboardView
                  projectName={proj.name}
                  data={projectDashboardData}
                  isOffline={isOffline}
                  onSubmitAskQuery={submitQuery}
                  onOpenSchedule={() =>
                    setRoute({ ...route, dashboardOpen: false, destination: 'project_schedule' })
                  }
                  onOpenMeeting={(meetingId) => openMeeting(meetingId, proj.id)}
                  onDrillDownWorkSpace={(filter) => {
                    setTemporaryDashboardFilter(filter as { progress?: '__UNSET__' | 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete'; stage?: string }); // view maps Not set → '__UNSET__'
                    setRoute({ ...route, dashboardOpen: false, destination: 'work_space' });
                  }}
                  chartsKey={`cwos_dashboard_hidden_charts:${accountIdState}`}
                  onDrillDownTasks={(filter) => {
                    setRoute({ ...route, dashboardOpen: false, destination: 'project_tasks' });
                    setTaskDrillDown(filter);
                  }}
                />
              )
            }
          >
            {isArchivedProject ? (
              <div
                data-testid="project-archived-banner"
                style={{
                  marginBottom: 'var(--cw-space-3)',
                  padding: '8px 12px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-status-warning-border)',
                  background: 'var(--cw-status-warning-bg)',
                  color: 'var(--cw-status-warning-text)',
                  fontSize: '13px'
                }}
              >
                This Project is archived and read-only.
              </div>
            ) : null}
            {route.destination === 'team' ? (
              <ProjectTeamWorkspace
                projectName={proj.name}
                data={projectTeamData}
                loading={projectTeamLoading}
                error={projectTeamError}
                readOnlyProject={isArchivedProject || orgLifecycle === 'restricted' || isOffline}
                onAddMembers={async ({ membershipIds, level }) => {
                  await webApiClient.addProjectTeamMembers(proj.id, {
                    membershipIds,
                    level,
                    preserveExistingDirectGrants: true
                  });
                  await refreshProjectTeam(proj.id);
                  await syncWorkspaceState();
                }}
                onPreviewRemoveMember={(memberId) =>
                  webApiClient.previewRemoveProjectTeamMemberImpact(proj.id, memberId)
                }
                onConfirmRemoveMember={async (memberId) => {
                  await webApiClient.removeProjectTeamMember(proj.id, memberId);
                  await refreshProjectTeam(proj.id);
                  await syncWorkspaceState();
                }}
                onLinkTeam={async (teamId, level) => {
                  await webApiClient.setProjectLinkedTeam(proj.id, teamId, level);
                  await refreshProjectTeam(proj.id);
                  await syncWorkspaceState();
                }}
                onUpdateLinkedTeamLevel={async (teamId, level) => {
                  await webApiClient.setProjectLinkedTeam(proj.id, teamId, level);
                  await refreshProjectTeam(proj.id);
                  await syncWorkspaceState();
                }}
                onUnlinkTeam={async (teamId) => {
                  await webApiClient.unlinkProjectTeam(proj.id, teamId);
                  await refreshProjectTeam(proj.id);
                  await syncWorkspaceState();
                }}
                onCreateGroup={async (name, memberIds) => {
                  await webApiClient.createProjectGroup(proj.id, { name, memberIds });
                  await refreshProjectTeam(proj.id);
                }}
                onRenameGroup={async (groupId, name) => {
                  await webApiClient.renameProjectGroup(proj.id, groupId, name);
                  await refreshProjectTeam(proj.id);
                }}
                onDeleteGroup={async (groupId) => {
                  await webApiClient.deleteProjectGroup(proj.id, groupId);
                  await refreshProjectTeam(proj.id);
                }}
                onAddGroupMember={async (groupId, memberId) => {
                  await webApiClient.addProjectGroupMember(proj.id, groupId, memberId);
                  await refreshProjectTeam(proj.id);
                }}
                onRemoveGroupMember={async (groupId, memberId) => {
                  await webApiClient.removeProjectGroupMember(proj.id, groupId, memberId);
                  await refreshProjectTeam(proj.id);
                }}
                onSetDirectGrant={async (memberId, level) => {
                  await webApiClient.setProjectDirectGrant(proj.id, memberId, level);
                  await refreshProjectTeam(proj.id);
                  await syncWorkspaceState();
                }}
                onRemoveDirectGrant={async (memberId) => {
                  await webApiClient.removeProjectDirectGrant(proj.id, memberId);
                  await refreshProjectTeam(proj.id);
                  await syncWorkspaceState();
                }}
              />
            ) : route.destination === 'overview' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                <ProjectOverviewView
                  loadState={listState(`overview:${proj.id}`)}
                  onReload={() => reloadList(`overview:${proj.id}`, () => refreshProjectOverview(proj.id))}
                  projectId={proj.id}
                  projectName={proj.name}
                  projectLifecycle={proj.lifecycle ?? 'active'}
                  effectiveAccess={proj.effectiveAccess ?? 'view'}
                  orgRestricted={orgLifecycle === 'restricted'}
                  aboutContent={proj.aboutContent ?? ''}
                  aboutRevision={proj.aboutRevision ?? 1}
                  aboutSaveStatus={aboutSaveStatus}
                  aboutStatusMessage={aboutStatusMessage}
                  onAutosaveAbout={(nextHtml, baseRev) =>
                    handleAutosaveProjectAbout(proj.id, proj.name, nextHtml, baseRev)
                  }
                  notes={savedDrafts
                    .filter(
                      (d) =>
                        d.projectId === proj.id &&
                        d.recordKind === 'project_note' &&
                        d.lifecycle !== 'trashed'
                    )
                    .map((d) => ({
                      id: d.id,
                      projectId: d.projectId,
                      title: d.title,
                      content: d.content,
                      categoryId: d.categoryId ?? null,
                      categoryName:
                        d.categoryName ??
                        (overviewCategoriesByProj[proj.id] ?? []).find((c) => c.id === d.categoryId)
                          ?.name ??
                        null,
                      lifecycle: 'active' as const,
                      rowRevision: d.rowRevision,
                      updatedAt: d.updatedAt,
                      trashedAt: d.trashedAt ?? null,
                      syncState: d.syncState
                    }))}
                  trashedNotes={overviewTrashedNotesByProj[proj.id] ?? []}
                  categories={overviewCategoriesByProj[proj.id] ?? []}
                  preferences={notesViewPreferences}
                  noteSaveStatus={noteSaveStatus}
                  noteStatusMessage={noteStatusMessage}
                  untitledDraft={untitledNoteDraft}
                  onSaveUntitledDraft={(draft) => {
                    setUntitledNoteDraft(draft);
                    if (draft) {
                      saveLocalUntitledNoteDraft(draft);
                    } else {
                      clearLocalUntitledNoteDraft(proj.id);
                    }
                  }}
                  onCreateNote={(input) =>
                    handleCreateOrUpdateNoteLocalFirst({
                      id: input.id,
                      projectId: proj.id,
                      title: input.title,
                      content: input.content,
                      categoryId: input.categoryId,
                      baseRevision: 0
                    })
                  }
                  onUpdateNote={(input) =>
                    handleCreateOrUpdateNoteLocalFirst({
                      id: input.noteId,
                      projectId: proj.id,
                      title: input.title,
                      content: input.content,
                      categoryId: input.categoryId,
                      baseRevision: input.expectedRevision
                    })
                  }
                  onTrashNote={async (noteId) => {
                    await webApiClient.trashProjectNote(proj.id, noteId);
                    setSavedDrafts((prev) => prev.filter((d) => d.id !== noteId));
                    await refreshProjectOverview(proj.id);
                    await syncWorkspaceState();
                  }}
                  onRestoreNote={async (noteId) => {
                    await webApiClient.restoreProjectNote(proj.id, noteId);
                    const trashedRes = await webApiClient.listProjectNotes(proj.id, 'trashed');
                    setOverviewTrashedNotesByProj((prev) => ({
                      ...prev,
                      [proj.id]: trashedRes.notes
                    }));
                    await refreshProjectOverview(proj.id);
                    await syncWorkspaceState();
                  }}
                  onLoadTrashedNotes={async () => {
                    if (isOffline) return;
                    const trashedRes = await webApiClient.listProjectNotes(proj.id, 'trashed');
                    setOverviewTrashedNotesByProj((prev) => ({
                      ...prev,
                      [proj.id]: trashedRes.notes
                    }));
                  }}
                  onCreateCategory={async (name) => {
                    const created = await webApiClient.createNoteCategory(proj.id, name);
                    setOverviewCategoriesByProj((prev) => ({
                      ...prev,
                      [proj.id]: [...(prev[proj.id] ?? []), created]
                    }));
                    return created;
                  }}
                  onRenameCategory={async (categoryId, name) => {
                    const renamed = await webApiClient.renameNoteCategory(proj.id, categoryId, name);
                    setOverviewCategoriesByProj((prev) => ({
                      ...prev,
                      [proj.id]: (prev[proj.id] ?? []).map((c) => (c.id === categoryId ? renamed : c))
                    }));
                    setSavedDrafts((prev) =>
                      prev.map((d) =>
                        d.projectId === proj.id && d.categoryId === categoryId
                          ? { ...d, categoryName: renamed.name }
                          : d
                      )
                    );
                  }}
                  onDeleteCategory={async (categoryId) => {
                    await webApiClient.deleteNoteCategory(proj.id, categoryId);
                    setOverviewCategoriesByProj((prev) => ({
                      ...prev,
                      [proj.id]: (prev[proj.id] ?? []).filter((c) => c.id !== categoryId)
                    }));
                    setSavedDrafts((prev) =>
                      prev.map((d) =>
                        d.projectId === proj.id && d.categoryId === categoryId
                          ? { ...d, categoryId: null, categoryName: null }
                          : d
                      )
                    );
                  }}
                  onUpdatePreferences={async (patch) => {
                    const next = { ...notesViewPreferences, ...patch };
                    setNotesViewPreferences(next);
                    if (!isOffline) {
                      try {
                        const saved = await webApiClient.updateNotesViewPreferences(patch);
                        setNotesViewPreferences(saved);
                      } catch {
                        // Retain personal UI state
                      }
                    }
                  }}
                  onLoadNotesOrder={isOffline ? undefined : async () => (await webApiClient.getNotesOrder(proj.id)).noteIds}
                  onSaveNotesOrder={isOffline ? undefined : async (noteIds) => { await webApiClient.saveNotesOrder(proj.id, noteIds); }}
                  attachmentsByNoteId={overviewAttachmentsByNote}
                  onLoadNoteAttachments={async (noteId) => {
                    if (isOffline) return;
                    try {
                      const res = await webApiClient.listNoteAttachments(proj.id, noteId);
                      setOverviewAttachmentsByNote((prev) => ({
                        ...prev,
                        [noteId]: res.attachments
                      }));
                    } catch {
                      // Keep existing state
                    }
                  }}
                  linkableFiles={overviewLinkableFiles}
                  storageDestinations={overviewStorageDestinations}
                  attachmentDefault={overviewAttachDefaultByProj[proj.id] ?? null}
                  onLinkExistingAttachment={async (noteId, file) => {
                    const linked = await webApiClient.linkNoteAttachment(proj.id, noteId, {
                      connectionId: file.connectionId,
                      physicalIdentityId: file.physicalIdentityId,
                      displayName: file.displayName,
                      relativePath: file.relativePath
                    });
                    setOverviewAttachmentsByNote((prev) => ({
                      ...prev,
                      [noteId]: [...(prev[noteId] ?? []), linked]
                    }));
                    return linked;
                  }}
                  onUploadNewAttachment={async (noteId, input) => {
                    try {
                      for (const file of input.files) {
                        const operationId = crypto.randomUUID();
                        const destPath = input.destinationRelativePath
                          ? `${input.destinationRelativePath.replace(/\/+$/, '')}/${file.name}`
                          : file.name;
                        const destConn = overviewStorageDestinations.find(
                          (d) => d.connectionId === input.connectionId
                        );
                        const physRes = await webApiClient.registerPhysicalIdentity({
                          providerKind: destConn?.providerKind ?? 'nas_smb',
                          providerObjectId: `upload:${operationId}:${file.name}`,
                          lastVerifiedName: file.name,
                          isDirectory: false
                        });
                        const uploaded = await webApiClient.uploadNoteAttachment(proj.id, noteId, {
                          operationId,
                          connectionId: input.connectionId,
                          physicalIdentityId:
                            physRes.physicalIdentityId ?? physRes.identityId ?? physRes.id ?? '',
                          displayName: file.name,
                          destinationRelativePath: destPath,
                          rememberAsProjectDefault: input.rememberAsProjectDefault,
                          transferVerified: true
                        });
                        setOverviewAttachmentsByNote((prev) => ({
                          ...prev,
                          [noteId]: [...(prev[noteId] ?? []), uploaded]
                        }));
                      }
                      await refreshProjectOverview(proj.id);
                      return { ok: true };
                    } catch (err) {
                      return {
                        ok: false,
                        error:
                          err instanceof Error
                            ? err.message
                            : 'Upload destination failed. Select another destination.'
                      };
                    }
                  }}
                  onRemoveAttachment={async (noteId, attachmentId) => {
                    await webApiClient.removeNoteAttachment(proj.id, noteId, attachmentId);
                    setOverviewAttachmentsByNote((prev) => ({
                      ...prev,
                      [noteId]: (prev[noteId] ?? []).filter((a) => a.id !== attachmentId)
                    }));
                  }}
                  onOpenAttachment={async (att) => {
                    if (desktopBridge) {
                      await desktopBridge.openVerifiedSource({
                        sourceIdentityId: att.physicalIdentityId,
                        contextId: proj.id
                      });
                    }
                  }}
                  documentsPreview={overviewDocsPreviewByProj[proj.id] ?? []}
                  allDocumentsEntries={overviewAllDocsByProj[proj.id] ?? []}
                  onOpenDocumentFile={async (entry) => {
                    if (desktopBridge) {
                      await desktopBridge.openVerifiedSource({
                        sourceIdentityId: entry.physicalIdentityId,
                        contextId: proj.id
                      });
                    }
                  }}
                  renderDocumentsBrowser={({ focusedFolderPath, onClearFocusedFolder, onBackToOverview }) => (
                    <ProjectDocumentsBrowserView
                      loadState={listState(`overview:${proj.id}`)}
                      onReload={() => reloadList(`overview:${proj.id}`, () => refreshProjectDocuments(proj.id))}
                      projectId={proj.id}
                      projectName={proj.name}
                      effectiveAccess={proj.effectiveAccess ?? 'view'}
                      orgLifecycle={orgLifecycle}
                      projectLifecycle={proj.lifecycle ?? 'active'}
                      isOffline={isOffline}
                      hasDesktopCompanion={Boolean(desktopBridge)}
                      entries={projectDocumentsEntriesByProj[proj.id] ?? []}
                      connections={projectDocumentsConnsByProj[proj.id] ?? []}
                      preferences={projectDocumentsPrefs}
                      focusedFolderPath={focusedFolderPath}
                      onClearFocusedFolder={onClearFocusedFolder}
                      onBackToOverview={onBackToOverview}
                      pinnedEntryIds={pinnedSourceEntryIds}
                      onTogglePinEntry={(entry, currentlyPinned) =>
                        handleToggleQuickAccessPin({
                          targetKind: 'project_document',
                          targetId: entry.inclusionId,
                          projectId: proj.id,
                          label: entry.displayName,
                          currentlyPinned
                        })
                      }
                      onUpdatePreferences={async (patch) => {
                        const next = { ...projectDocumentsPrefs, ...patch };
                        setProjectDocumentsPrefs(next);
                        if (!isOffline) {
                          try {
                            const saved = await webApiClient.updateProjectDocumentsPreferences(patch);
                            setProjectDocumentsPrefs(saved);
                          } catch {
                            // Retain personal preference locally
                          }
                        }
                      }}
                      onReloadDocuments={(includeHidden) =>
                        refreshProjectDocuments(proj.id, includeHidden)
                      }
                      onAddFiles={async () => {
                        if (!desktopBridge) return;
                        const picked = await desktopBridge.selectSourceFiles(proj.id);
                        if (picked.cancelled) return;
                        for (const ticket of picked.tickets) {
                          await desktopBridge.connectSource({
                            selectionToken: ticket.selectionToken,
                            contextId: proj.id,
                            sectionScope: 'project_documents',
                            scopeOwnership: 'organisation'
                          });
                        }
                        await refreshProjectOverview(proj.id);
                      }}
                      onAddFolder={async () => {
                        if (!desktopBridge) return;
                        const picked = await desktopBridge.selectSourceFolder(proj.id);
                        if (picked.cancelled || !picked.selectionToken) return;
                        await desktopBridge.connectSource({
                          selectionToken: picked.selectionToken,
                          contextId: proj.id,
                          sectionScope: 'project_documents',
                          scopeOwnership: 'organisation'
                        });
                        await refreshProjectOverview(proj.id);
                      }}
                      onNewFolder={async ({ destinationConnectionId, parentIdentityId, folderName }) => {
                        if (!desktopBridge) return;
                        const prepared = await desktopBridge.prepareFileAction({
                          operation: 'create_folder',
                          sourceIdentityId: parentIdentityId ?? crypto.randomUUID(),
                          destinationConnectionId,
                          targetName: folderName,
                          collisionPolicy: 'keep_both'
                        });
                        await desktopBridge.executeFileAction({
                          preparedActionId: prepared.preparedActionId,
                          confirmationId: prepared.confirmationId
                        });
                        await refreshProjectOverview(proj.id);
                      }}
                      onOpenFile={async (entry) => {
                        if (desktopBridge) {
                          await desktopBridge.openVerifiedSource({
                            sourceIdentityId: entry.physicalIdentityId,
                            contextId: proj.id
                          });
                        }
                      }}
                      onRenameEntry={async ({ entry, targetName, collisionPolicy, confirmReplace }) => {
                        if (!desktopBridge) return;
                        const prepared = await desktopBridge.prepareFileAction({
                          operation: 'rename',
                          sourceIdentityId: entry.physicalIdentityId,
                          destinationConnectionId: entry.connectionId,
                          targetName,
                          collisionPolicy,
                          confirmReplace
                        });
                        await desktopBridge.executeFileAction({
                          preparedActionId: prepared.preparedActionId,
                          confirmationId: prepared.confirmationId
                        });
                        await refreshProjectOverview(proj.id);
                      }}
                      onMoveOrCopyEntry={async ({
                        operation,
                        entry,
                        destinationConnectionId,
                        destinationFolderId,
                        targetName,
                        collisionPolicy,
                        confirmReplace,
                        crossProviderApproved
                      }) => {
                        if (!desktopBridge) return;
                        const prepared = await desktopBridge.prepareFileAction({
                          operation,
                          sourceIdentityId: entry.physicalIdentityId,
                          destinationConnectionId,
                          destinationFolderIdentityId: destinationFolderId,
                          targetName,
                          collisionPolicy,
                          confirmReplace,
                          crossProviderApproved
                        });
                        await desktopBridge.executeFileAction({
                          preparedActionId: prepared.preparedActionId,
                          confirmationId: prepared.confirmationId
                        });
                        await refreshProjectOverview(proj.id);
                      }}
                      onRemoveInclusion={async (inclusionId) => {
                        await webApiClient.removeSourceInclusion(inclusionId);
                        await refreshProjectOverview(proj.id);
                      }}
                      onSetVisibility={async (inclusionId, hiddenFromSection) => {
                        await webApiClient.setInclusionVisibility(inclusionId, hiddenFromSection);
                        await refreshProjectOverview(proj.id);
                      }}
                      onDeleteFromStorage={async (entry) => {
                        if (!desktopBridge) return;
                        const prepared = await desktopBridge.prepareFileAction({
                          operation: 'delete_from_storage',
                          sourceIdentityId: entry.physicalIdentityId,
                          destinationConnectionId: entry.connectionId,
                          targetName: entry.displayName,
                          collisionPolicy: 'keep_both',
                          confirmDeleteFromStorage: true
                        });
                        await desktopBridge.executeFileAction({
                          preparedActionId: prepared.preparedActionId,
                          confirmationId: prepared.confirmationId
                        });
                        await refreshProjectOverview(proj.id);
                      }}
                      onDisconnectSource={async (connectionId) => {
                        await webApiClient.disconnectSourceConnection(connectionId);
                        await refreshProjectOverview(proj.id);
                      }}
                      onReconnectSource={async (connectionId) => {
                        await webApiClient.reconnectSourceConnection(connectionId);
                        await refreshProjectOverview(proj.id);
                      }}
                      onLocateSource={async (sourceIdentityId, confirmUseAsReplacement) => {
                        if (!desktopBridge) return;
                        const picked = await desktopBridge.selectSourceFiles(proj.id);
                        if (picked.cancelled || picked.tickets.length === 0) return;
                        await desktopBridge.locateSource({
                          sourceIdentityId,
                          selectionToken: picked.tickets[0]!.selectionToken,
                          confirmUseAsReplacement
                        });
                        await refreshProjectOverview(proj.id);
                      }}
                      onDiscardDisconnectedMetadata={async (inclusionId) => {
                        await webApiClient.discardInclusionMetadata(inclusionId);
                        await refreshProjectOverview(proj.id);
                      }}
                      onSetClipboard={async (intent, entry) => {
                        if (desktopBridge) {
                          await desktopBridge.setFileClipboard({
                            intent,
                            sourceIdentityId: entry.physicalIdentityId,
                            sourceConnectionId: entry.connectionId,
                            sourceContextId: proj.id
                          });
                        }
                      }}
                      onClearClipboard={async () => {
                        if (desktopBridge) {
                          await desktopBridge.clearFileClipboard();
                        }
                      }}
                    />
                  )}
                  conflicts={syncConflicts
                    .filter(
                      (c) =>
                        c.projectId === proj.id &&
                        (c.recordKind === 'project_about' || c.recordKind === 'project_note')
                    )
                    .map((c) => ({
                      conflictId: c.conflictId,
                      recordKind: c.recordKind,
                      recordId: c.recordId,
                      authoritativeRevision: c.detail.authoritativeRevision,
                      authoritativeContent: c.detail.authoritativeContent,
                      localContent: c.localPayload
                    }))}
                  onResolveConflict={async (conflictId, resolution) => {
                    const target = syncConflicts.find((c) => c.conflictId === conflictId);
                    if (target) {
                      await handleResolveBrowserConflict(target, resolution);
                      await refreshProjectOverview(proj.id);
                    }
                  }}
                />

                {quarantineNotice}

                {persistenceDiag ? (
                  <p style={{ margin: 0, fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                    {persistenceDiag.limitationNote}
                  </p>
                ) : null}
              </div>
            ) : route.destination === 'work_space' ? (
              <WorkSpaceView
                projectId={proj.id}
                projectName={proj.name}
                effectiveAccess={proj.effectiveAccess ?? 'view'}
                orgLifecycle={orgLifecycle}
                projectLifecycle={proj.lifecycle ?? 'active'}
                isOffline={isOffline}
                hasDesktopCompanion={Boolean(desktopBridge)}
                folderElsewhere={desktopBridge && folderElsewhere ? {
                  name: folderElsewhere,
                  onChoose: () => {
                    void desktopBridge.selectSourceFolder(proj.id).then(
                      (picked) => { if (!picked.cancelled) setFolderToMap({ projectId: proj.id, selectionToken: picked.selectionToken, path: picked.resolvedPath ?? picked.label }); },
                      (err) => setWorkSpaceActionError(err instanceof Error ? err.message : 'The folder could not be opened. Try again.')
                    );
                  }
                } : null}
                entries={workSpaceEntries}
                connections={workSpaceConnections}
                approvedStages={workSpaceApprovedStages}
                preferences={workSpacePreferences}
                temporaryDashboardFilter={temporaryDashboardFilter}
                includeHidden={workSpaceIncludeHidden}
                clipboardItem={workSpaceClipboard}
                loading={workSpaceLoading}
                actionError={workSpaceActionError}
                pendingConflict={workSpaceConflict}
                onDismissError={() => setWorkSpaceActionError(null)}
                stageConfiguration={(role === 'admin' || role === 'owner') && orgLifecycle === 'active' && !isOffline ? {
                  load: async () => (await webApiClient.getOrgWorkSpaceStages(true)).stages,
                  save: saveStudioStages,
                  rename: async (id, expectedLabel, label) => {
                    const updated = await webApiClient.renameOrgWorkSpaceStage(id, expectedLabel, label);
                    setOrgStageSettings(updated.stages);
                    setWorkSpaceApprovedStages(updated.stages.filter((stage) => stage.isActive)
                      .map(({ id: stageId, label: stageLabel, sortOrder }) => ({ id: stageId, label: stageLabel, sortOrder })));
                    const aliases = new Map(Object.entries(updated.stageAliases));
                    setWorkSpaceEntries((entries) => entries.map((entry) => entry.stage && aliases.has(entry.stage)
                      ? { ...entry, stage: aliases.get(entry.stage)! } : entry));
                    void refreshProjectWorkSpace(proj.id);
                    return updated.stages;
                  }
                } : undefined}
                onUpdatePreferences={handleUpdateWorkSpacePreferences}
                onClearDashboardFilter={() => setTemporaryDashboardFilter(null)}
                onToggleIncludeHidden={(next) => {
                  setWorkSpaceIncludeHidden(next);
                  void refreshProjectWorkSpace(proj.id, next);
                }}
                onAddFiles={async () => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError(
                      'Selecting real OS or NAS files requires the Creative Work OS Desktop Companion app.'
                    );
                    return;
                  }
                  const picked = await desktopBridge.selectSourceFiles(proj.id);
                  if (picked.cancelled) return;
                  for (const ticket of picked.tickets) {
                    await desktopBridge.connectSource({
                      selectionToken: ticket.selectionToken,
                      contextId: proj.id,
                      sectionScope: 'work_space',
                      scopeOwnership: 'organisation'
                    });
                  }
                  await refreshProjectWorkSpace(proj.id);
                }}
                onAddFolder={async () => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError(
                      'Connecting real storage folders requires the Creative Work OS Desktop Companion app.'
                    );
                    return;
                  }
                  const picked = await desktopBridge.selectSourceFolder(proj.id);
                  if (picked.cancelled) return;
                  await desktopBridge.connectSource({
                    selectionToken: picked.selectionToken,
                    contextId: proj.id,
                    sectionScope: 'work_space',
                    scopeOwnership: 'organisation'
                  });
                  await refreshProjectWorkSpace(proj.id);
                }}
                onCreateFolder={async ({
                  folderName,
                  destinationConnectionId,
                  parentFolderIdentityId,
                  pickNewRootPath
                }) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError(
                      'Creating physical folders on customer storage requires the Desktop Companion app.'
                    );
                    return;
                  }
                  try {
                    let targetConnId = destinationConnectionId;
                    if (pickNewRootPath || !targetConnId) {
                      const ticket = await desktopBridge.selectSourceFolder(proj.id);
                      if (ticket.cancelled) return;
                      const conn = await desktopBridge.connectSource({
                        selectionToken: ticket.selectionToken,
                        contextId: proj.id,
                        sectionScope: 'work_space',
                        scopeOwnership: 'organisation'
                      });
                      targetConnId = conn.connectionId;
                    }
                    const prep = await desktopBridge.prepareFileAction({
                      operation: 'create_folder',
                      sourceIdentityId: parentFolderIdentityId ?? crypto.randomUUID(),
                      destinationConnectionId: targetConnId,
                      targetName: folderName,
                      collisionPolicy: 'keep_both'
                    });
                    await desktopBridge.executeFileAction({
                      preparedActionId: prep.preparedActionId,
                      confirmationId: prep.confirmationId
                    });
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(
                      err instanceof Error ? err.message : 'Unable to create folder on storage'
                    );
                  }
                }}
                onOpenFile={async (entry) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError(
                      'Opening verified local/NAS files requires the Desktop Companion app.'
                    );
                    return;
                  }
                  try {
                    await desktopBridge.openVerifiedSource({
                      sourceIdentityId: entry.sourceIdentityId,
                      contextId: proj.id
                    });
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Unable to open file');
                  }
                }}
                onShowInFolder={async (entry) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError('Show in Folder requires the Desktop Companion app.');
                    return;
                  }
                  await desktopBridge
                    .showInFolder({ sourceIdentityId: entry.sourceIdentityId, contextId: proj.id })
                    .catch((err) =>
                      setWorkSpaceActionError(err instanceof Error ? err.message : 'Unable to locate in storage')
                    );
                }}
                onRenameEntry={async (entry, nextName) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError('Renaming physical files requires the Desktop Companion app.');
                    return;
                  }
                  try {
                    const prep = await desktopBridge.prepareFileAction({
                      operation: 'rename',
                      sourceIdentityId: entry.sourceIdentityId,
                      destinationConnectionId: entry.connectionId,
                      targetName: nextName,
                      collisionPolicy: 'keep_both'
                    });
                    await desktopBridge.executeFileAction({
                      preparedActionId: prep.preparedActionId,
                      confirmationId: prep.confirmationId
                    });
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Rename failed');
                  }
                }}
                onCopyOrMoveEntry={async ({
                  operation,
                  entry,
                  destinationConnectionId,
                  collisionPolicy,
                  confirmReplace,
                  crossProviderApproved
                }) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError('Copy/Move operations require the Desktop Companion app.');
                    return;
                  }
                  try {
                    const prep = await desktopBridge.prepareFileAction({
                      operation,
                      sourceIdentityId: entry.sourceIdentityId,
                      destinationConnectionId,
                      targetName: entry.displayName,
                      collisionPolicy,
                      confirmReplace,
                      crossProviderApproved
                    });
                    await desktopBridge.executeFileAction({
                      preparedActionId: prep.preparedActionId,
                      confirmationId: prep.confirmationId
                    });
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : `${operation} failed`);
                  }
                }}
                onDeleteFromStorage={async (entry) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError(
                      'Deleting physical files from storage requires the Desktop Companion app.'
                    );
                    return;
                  }
                  try {
                    const prep = await desktopBridge.prepareFileAction({
                      operation: 'delete_from_storage',
                      sourceIdentityId: entry.sourceIdentityId,
                      destinationConnectionId: entry.connectionId,
                      targetName: entry.displayName,
                      collisionPolicy: 'keep_both',
                      confirmDeleteFromStorage: true
                    });
                    await desktopBridge.executeFileAction({
                      preparedActionId: prep.preparedActionId,
                      confirmationId: prep.confirmationId
                    });
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Delete failed');
                  }
                }}
                onSetClipboard={async (intent, entry) => {
                  if (desktopBridge) {
                    await desktopBridge
                      .setFileClipboard({
                        intent,
                        sourceIdentityId: entry.sourceIdentityId,
                        sourceConnectionId: entry.connectionId,
                        sourceContextId: proj.id
                      })
                      .catch((err) =>
                        setWorkSpaceActionError(err instanceof Error ? err.message : 'Clipboard failed')
                      );
                  }
                  setWorkSpaceClipboard({
                    intent,
                    sourceIdentityId: entry.sourceIdentityId,
                    connectionId: entry.connectionId,
                    displayName: entry.displayName
                  });
                }}
                onTransferFile={async (operation, file, folder) => {
                  if (!desktopBridge) return;
                  const prepared = await desktopBridge.prepareFileAction({
                    operation,
                    sourceIdentityId: file.sourceIdentityId,
                    destinationConnectionId: folder.connectionId,
                    destinationFolderIdentityId: folder.sourceIdentityId,
                    targetName: file.displayName,
                    collisionPolicy: 'keep_both'
                  });
                  await desktopBridge.executeFileAction({ preparedActionId: prepared.preparedActionId, confirmationId: prepared.confirmationId });
                  await refreshProjectWorkSpace(proj.id);
                }}
                onPasteIntoFolder={async (targetFolder) => {
                  if (!workSpaceClipboard) return;
                  const srcEntry = workSpaceEntries.find(
                    (e) => e.sourceIdentityId === workSpaceClipboard.sourceIdentityId
                  );
                  if (!srcEntry) return;
                  if (!desktopBridge) {
                    setWorkSpaceActionError('Paste onto real storage requires the Desktop Companion app.');
                    return;
                  }
                  try {
                    const prep = await desktopBridge.prepareFileAction({
                      operation: workSpaceClipboard.intent === 'cut' ? 'move' : 'copy',
                      sourceIdentityId: srcEntry.sourceIdentityId,
                      destinationConnectionId: targetFolder.connectionId,
                      destinationFolderIdentityId: targetFolder.sourceIdentityId,
                      targetName: srcEntry.displayName,
                      collisionPolicy: 'keep_both',
                      crossProviderApproved: workSpaceClipboard.intent === 'cut'
                    });
                    await desktopBridge.executeFileAction({
                      preparedActionId: prep.preparedActionId,
                      confirmationId: prep.confirmationId
                    });
                    if (workSpaceClipboard.intent === 'cut') setWorkSpaceClipboard(null);
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Paste failed');
                  }
                }}
                onSetVisibility={async (entry, hidden) => {
                  try {
                    if (desktopBridge) {
                      await desktopBridge.setSourceVisibility({
                        inclusionId: entry.inclusionId,
                        contextId: proj.id,
                        hiddenFromSection: hidden
                      });
                    } else {
                      await webApiClient.setInclusionVisibility(entry.inclusionId, hidden);
                    }
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Visibility update failed');
                  }
                }}
                onRemoveInclusion={async (entry) => {
                  try {
                    if (desktopBridge) {
                      await desktopBridge.removeInclusion({
                        inclusionId: entry.inclusionId,
                        contextId: proj.id
                      });
                    } else {
                      await webApiClient.removeSourceInclusion(entry.inclusionId);
                    }
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Remove failed');
                  }
                }}
                onTogglePin={async (entry) => {
                  const personalTargetKind = entry.isDirectory ? 'work_space_folder' : 'work_space_file';
                  try {
                    await handleToggleQuickAccessPin({
                      targetKind: personalTargetKind,
                      targetId: entry.inclusionId,
                      projectId: proj.id,
                      label: entry.displayName,
                      currentlyPinned: entry.pinned
                    });
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Pin update failed');
                  }
                }}
                onDisconnectConnection={async (conn) => {
                  try {
                    if (desktopBridge) {
                      await desktopBridge.disconnectSource({
                        connectionId: conn.connectionId,
                        confirmDisconnect: true
                      });
                    } else {
                      await webApiClient.disconnectSourceConnection(conn.connectionId);
                    }
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Disconnect failed');
                  }
                }}
                onReconnectConnection={async (conn) => {
                  try {
                    if (desktopBridge) {
                      const pick = await desktopBridge.selectSourceFolder(proj.id);
                      if (pick.cancelled) return;
                      await desktopBridge.reconnectSource({
                        connectionId: conn.connectionId,
                        selectionToken: pick.selectionToken
                      });
                    } else {
                      await webApiClient.reconnectSourceConnection(conn.connectionId);
                    }
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Reconnect failed');
                  }
                }}
                onDiscardConnectionMetadata={async (conn) => {
                  try {
                    const related = workSpaceEntries.filter((e) => e.connectionId === conn.connectionId);
                    for (const item of related) {
                      if (desktopBridge) {
                        await desktopBridge.discardSourceMetadata({
                          inclusionId: item.inclusionId,
                          contextId: proj.id
                        });
                      } else {
                        await webApiClient.discardInclusionMetadata(item.inclusionId);
                      }
                    }
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'Discard metadata failed');
                  }
                }}
                onLocateEntry={async (entry) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError('Locate File requires the Desktop Companion app.');
                    return;
                  }
                  const pick = await desktopBridge.selectSourceFiles(proj.id);
                  if (pick.cancelled || !pick.tickets[0]) return;
                  const res = await desktopBridge.locateSource({
                    sourceIdentityId: entry.sourceIdentityId,
                    selectionToken: pick.tickets[0].selectionToken,
                    confirmUseAsReplacement: false
                  });
                  if (!res.resolved) {
                    setWorkSpaceActionError(
                      'Selected file did not match original physical identity; confirmation required for replacement.'
                    );
                  }
                  await refreshProjectWorkSpace(proj.id);
                }}
                onUpdateMetadata={async (entry, patch) => {
                  setWorkSpaceActionError(null);
                  try {
                    if (isOffline && !desktopBridge) {
                      await saveLocalWorkSpaceMetadataDraftAndQueueSync({
                        inclusionId: entry.inclusionId,
                        projectId: proj.id,
                        displayName: entry.displayName,
                        description:
                          patch.description !== undefined ? patch.description : entry.description,
                        stage: patch.stage !== undefined ? patch.stage : entry.stage,
                        progress: patch.progress !== undefined ? patch.progress : entry.progress,
                        referenceNumber:
                          patch.referenceNumber !== undefined
                            ? patch.referenceNumber
                            : entry.referenceNumber,
                        baseRevision: entry.rowRevision,
                        baseFieldRevisions: entry.fieldRevisions
                      });
                      await hydrateFromBrowserStore();
                      setWorkSpaceEntries((prev) =>
                        prev.map((item) =>
                          item.inclusionId === entry.inclusionId
                            ? {
                                ...item,
                                description:
                                  patch.description !== undefined ? patch.description : item.description,
                                stage: patch.stage !== undefined ? patch.stage : item.stage,
                                progress: patch.progress !== undefined ? patch.progress : item.progress,
                                referenceNumber:
                                  patch.referenceNumber !== undefined
                                    ? patch.referenceNumber
                                    : item.referenceNumber,
                                syncState: 'pending_local'
                              }
                            : item
                        )
                      );
                      return;
                    }
                    if (!isOffline) {
                      try {
                        await webApiClient.updateInclusionMetadata(entry.inclusionId, {
                          ...patch,
                          expectedRevision: entry.rowRevision,
                          baseFieldRevisions: entry.fieldRevisions
                        });
                      } catch (apiErr) {
                        if (!(apiErr instanceof ApiClientError && apiErr.statusCode === 404 && desktopBridge)) {
                          throw apiErr;
                        }
                      }
                    }
                    if (desktopBridge) {
                      await desktopBridge.updateSourceMetadata({
                        inclusionId: entry.inclusionId,
                        contextId: proj.id,
                        ...patch
                      });
                    }
                    await refreshProjectWorkSpace(proj.id);
                  } catch (err) {
                    if (err instanceof ApiClientError && err.statusCode === 409 && err.details) {
                      setWorkSpaceConflict({
                        inclusionId: entry.inclusionId,
                        fileName: entry.displayName,
                        conflictingFields: (err.details.conflictingFields as string[]) ?? ['metadata'],
                        authoritativeRevision: Number(err.details.authoritativeRevision ?? entry.rowRevision),
                        authoritativeContent: err.details.authoritativeContent as WorkSpaceConflictPrompt['authoritativeContent'],
                        localPatch: patch
                      });
                    } else {
                      setWorkSpaceActionError(
                        err instanceof Error ? err.message : 'Unable to save Work Space metadata'
                      );
                    }
                  }
                }}
                onResolveMetadataConflict={async (resolution) => {
                  if (!workSpaceConflict) return;
                  const conflict = workSpaceConflict;
                  setWorkSpaceConflict(null);
                  if (resolution === 'keep_authoritative') {
                    await refreshProjectWorkSpace(proj.id);
                    return;
                  }
                  await webApiClient.updateInclusionMetadata(conflict.inclusionId, {
                    ...conflict.localPatch,
                    expectedRevision: conflict.authoritativeRevision,
                    baseFieldRevisions: conflict.authoritativeContent.fieldRevisions
                  });
                  if (desktopBridge) {
                    await desktopBridge.updateSourceMetadata({
                      inclusionId: conflict.inclusionId,
                      contextId: proj.id,
                      ...conflict.localPatch
                    });
                  }
                  await refreshProjectWorkSpace(proj.id);
                }}
              />
            ) : route.destination === 'project_library' ? (
              <LibraryView
                scope="project_library"
                hasDesktopCompanion={Boolean(desktopBridge)}
                loadState={listState(`library:${proj.id}`)}
                projectId={proj.id}
                title="Project Library"
                orgRole={role}
                orgLifecycle={orgLifecycle}
                projectAccess={proj.effectiveAccess ?? 'view'}
                projectLifecycle={proj.lifecycle ?? 'active'}
                isOffline={isOffline}
                entries={projectLibraryEntriesByProj[proj.id] ?? []}
                connections={projectLibraryConnsByProj[proj.id] ?? []}
                preferences={projectLibraryPrefs}
                editableProjects={[{ projectId: proj.id, projectName: proj.name }]}
                pinnedEntryIds={pinnedSourceEntryIds}
                onTogglePinEntry={(entry, currentlyPinned) =>
                  handleToggleQuickAccessPin({
                    targetKind: 'project_library_item',
                    targetId: entry.inclusionId,
                    projectId: proj.id,
                    label: entry.displayName,
                    currentlyPinned
                  })
                }
                onUpdatePreferences={async (patch) => {
                  setProjectLibraryPrefs((prev) => ({ ...prev, ...patch }));
                  if (!isOffline) {
                    const saved = await webApiClient
                      .updateLibraryPreferences('project_library', patch)
                      .catch(() => null);
                    if (saved) setProjectLibraryPrefs(saved);
                  }
                }}
                onReload={(incHidden) => refreshProjectLibrary(proj.id, incHidden)}
                onAddFiles={async () => {
                  if (!desktopBridge) return;
                  const picked = await desktopBridge.selectSourceFiles(proj.id);
                  if (picked.cancelled) return;
                  for (const ticket of picked.tickets) {
                    await desktopBridge.connectSource({
                      selectionToken: ticket.selectionToken,
                      contextId: proj.id,
                      sectionScope: 'project_library',
                      scopeOwnership: 'organisation'
                    });
                  }
                  await refreshProjectLibrary(proj.id);
                }}
                onAddFolder={async () => {
                  if (!desktopBridge) return;
                  const picked = await desktopBridge.selectSourceFolder(proj.id);
                  if (picked.cancelled || !picked.selectionToken) return;
                  await desktopBridge.connectSource({
                    selectionToken: picked.selectionToken,
                    contextId: proj.id,
                    sectionScope: 'project_library',
                    scopeOwnership: 'organisation'
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onNewFolder={async ({ destinationConnectionId, parentIdentityId, folderName }) => {
                  if (!desktopBridge) return;
                  const prepared = await desktopBridge.prepareFileAction({
                    operation: 'create_folder',
                    sourceIdentityId: parentIdentityId ?? crypto.randomUUID(),
                    destinationConnectionId,
                    targetName: folderName,
                    collisionPolicy: 'keep_both'
                  });
                  await desktopBridge.executeFileAction({
                    preparedActionId: prepared.preparedActionId,
                    confirmationId: prepared.confirmationId
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onOpenFile={async (entry) => {
                  if (desktopBridge) {
                    await desktopBridge.openVerifiedSource({
                      sourceIdentityId: entry.physicalIdentityId,
                      contextId: proj.id
                    });
                  }
                }}
                onSaveDescription={async ({ entry, description }) => {
                  await webApiClient.updateInclusionMetadata(entry.inclusionId, {
                    description,
                    expectedRevision: entry.descriptionRowRevision
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onCopyToProject={async ({ entry, destinationProjectId, destinationSectionScope, destinationConnectionId, targetName }) => {
                  if (!desktopBridge) return;
                  const prepared = await desktopBridge.prepareFileAction({
                    operation: 'copy',
                    sourceIdentityId: entry.physicalIdentityId,
                    destinationConnectionId,
                    targetName,
                    collisionPolicy: 'keep_both'
                  });
                  await desktopBridge.executeFileAction({
                    preparedActionId: prepared.preparedActionId,
                    confirmationId: prepared.confirmationId
                  });
                  const phys = await webApiClient.registerPhysicalIdentity({
                    providerKind: entry.providerKind,
                    providerObjectId: `copy:${crypto.randomUUID()}:${targetName}`,
                    lastVerifiedName: targetName,
                    isDirectory: entry.isDirectory
                  });
                  await webApiClient.copyLibraryToProject({
                    sourceInclusionId: entry.inclusionId,
                    destinationProjectId,
                    destinationSectionScope,
                    destinationConnectionId,
                    newPhysicalIdentityId: phys.physicalIdentityId ?? phys.identityId ?? phys.id ?? '',
                    displayName: targetName
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onRenameEntry={async ({ entry, targetName, collisionPolicy, confirmReplace }) => {
                  if (!desktopBridge) return;
                  const prepared = await desktopBridge.prepareFileAction({
                    operation: 'rename',
                    sourceIdentityId: entry.physicalIdentityId,
                    destinationConnectionId: entry.connectionId,
                    targetName,
                    collisionPolicy,
                    confirmReplace
                  });
                  await desktopBridge.executeFileAction({
                    preparedActionId: prepared.preparedActionId,
                    confirmationId: prepared.confirmationId
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onMoveOrCopyEntry={async ({ operation, entry, destinationConnectionId, destinationFolderId, targetName, collisionPolicy, confirmReplace }) => {
                  if (!desktopBridge) return;
                  const prepared = await desktopBridge.prepareFileAction({
                    operation,
                    sourceIdentityId: entry.physicalIdentityId,
                    destinationConnectionId,
                    destinationFolderIdentityId: destinationFolderId,
                    targetName,
                    collisionPolicy,
                    confirmReplace
                  });
                  await desktopBridge.executeFileAction({
                    preparedActionId: prepared.preparedActionId,
                    confirmationId: prepared.confirmationId
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onRemoveInclusion={async (inclusionId) => {
                  await webApiClient.removeSourceInclusion(inclusionId);
                  await refreshProjectLibrary(proj.id);
                }}
                onSetVisibility={async (inclusionId, hidden) => {
                  await webApiClient.setInclusionVisibility(inclusionId, hidden);
                  await refreshProjectLibrary(proj.id);
                }}
                onDeleteFromStorage={async (entry) => {
                  if (!desktopBridge) return;
                  const prepared = await desktopBridge.prepareFileAction({
                    operation: 'delete_from_storage',
                    sourceIdentityId: entry.physicalIdentityId,
                    destinationConnectionId: entry.connectionId,
                    targetName: entry.displayName,
                    collisionPolicy: 'keep_both',
                    confirmDeleteFromStorage: true
                  });
                  await desktopBridge.executeFileAction({
                    preparedActionId: prepared.preparedActionId,
                    confirmationId: prepared.confirmationId
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onDisconnectSource={async (connectionId) => {
                  await webApiClient.disconnectSourceConnection(connectionId);
                  await refreshProjectLibrary(proj.id);
                }}
                onReconnectSource={async (connectionId) => {
                  await webApiClient.reconnectSourceConnection(connectionId);
                  await refreshProjectLibrary(proj.id);
                }}
                onLocateSource={async (sourceIdentityId, confirmUseAsReplacement) => {
                  if (!desktopBridge) return;
                  const picked = await desktopBridge.selectSourceFiles(proj.id);
                  if (picked.cancelled || picked.tickets.length === 0) return;
                  await desktopBridge.locateSource({
                    sourceIdentityId,
                    selectionToken: picked.tickets[0]!.selectionToken,
                    confirmUseAsReplacement
                  });
                  await refreshProjectLibrary(proj.id);
                }}
                onDiscardDisconnectedMetadata={async (inclusionId) => {
                  await webApiClient.discardInclusionMetadata(inclusionId);
                  await refreshProjectLibrary(proj.id);
                }}
              />
            ) : route.destination === 'project_tasks' ? (
              renderTasks('project', proj)
            ) : route.destination === 'project_schedule' ? (
              renderScheduleWorkspace('project', proj)
            ) : route.destination === 'project_meetings' ? (
              renderMeetingsWorkspace('project', proj)
            ) : route.destination === 'contacts' ? (
              <ProjectContactsWorkspace
                loadState={listState(`contacts:${proj.id}`)}
                onReload={() => reloadList(`contacts:${proj.id}`, () => refreshProjectContacts(proj.id))}
                projectId={proj.id}
                effectiveAccess={proj.effectiveAccess ?? 'view'}
                orgLifecycle={orgLifecycle}
                projectLifecycle={proj.lifecycle ?? 'active'}
                people={projectContactsByProj[proj.id]?.people ?? []}
                companies={projectContactsByProj[proj.id]?.companies ?? []}
                roleSuggestions={projectContactsByProj[proj.id]?.roleSuggestions ?? []}
                directoryPeople={contactPeople}
                directoryCompanies={contactCompanies}
                onAddExistingContact={async (input) => {
                  await webApiClient.addProjectContact(proj.id, input);
                  await refreshProjectContacts(proj.id);
                }}
                onCreateAndAddPerson={async (input) => {
                  await webApiClient.createPersonContact({
                    name: input.name,
                    designation: input.designation,
                    companyId: input.companyId,
                    emails: input.emails,
                    phones: input.phones,
                    addToProject: { projectId: proj.id, projectRole: input.projectRole }
                  });
                  await refreshProjectContacts(proj.id);
                }}
                onCreateAndAddCompany={async (input) => {
                  await webApiClient.createCompanyContact({
                    name: input.name,
                    website: input.website,
                    generalEmail: input.generalEmail,
                    addToProject: { projectId: proj.id, projectRole: input.projectRole }
                  });
                  await refreshProjectContacts(proj.id);
                }}
                onUpdateProjectRole={async (associationId, projectRole) => {
                  await webApiClient.updateProjectContactRole(proj.id, associationId, projectRole);
                  await refreshProjectContacts(proj.id);
                }}
                onRemoveProjectContact={async (item) => {
                  await webApiClient.removeProjectContact(proj.id, item.associationId);
                  await refreshProjectContacts(proj.id);
                }}
                onOpenContactDetails={(kind, contactId) => {
                  setRoute({ view: 'contacts' });
                  if (kind === 'person') {
                    void webApiClient.getPersonContactDetails(contactId).then(setSelectedPersonDetails);
                  } else {
                    void webApiClient.getCompanyContactDetails(contactId).then(setSelectedCompanyDetails);
                  }
                }}
              />
            ) : (
              <ContextualState
                kind="empty"
                title="Project workspace"
                message="Select a Project destination."
              />
            )}
          </ProjectShell>
        );
      }

      case 'chat':
        return chatClient && accountIdState ? (
          <ChatDestination
            client={chatClient}
            accountId={accountIdState}
            narrow={mobile}
            isOffline={isOffline}
            orgLifecycle={orgLifecycle}
            desktop={Boolean(desktopBridge)}
            projects={taskProjects}
            selected={route.conversationId ? { conversationId: route.conversationId, messageId: route.messageId ?? null } : null}
            onSelect={(next) => setRoute({ view: 'chat', ...next })}
            onOpenProject={(projectId) => setRoute({ view: 'project', origin: 'projects', projectId, destination: 'work_space', dashboardOpen: false })}
            onOpenRecord={openChatRecord}
          />
        ) : null;

      case 'org_settings': {
        if (role !== 'admin' && role !== 'owner') {
          return (
            <ContextualState
              kind="error"
              headingLevel={1}
              title="Unavailable"
              message="Organisation Settings is restricted to active Organisation Admins and Owners."
            />
          );
        }
        const safeTab = role !== 'owner' && route.tab === 'management' ? 'general' : route.tab;
        const settingsTabs = [
          { id: 'general', label: 'General' },
          { id: 'connections', label: 'Connections' },
          { id: 'billing', label: 'Subscription & Billing' },
          ...(role === 'owner' ? [{ id: 'management', label: 'Organisation Management' }] : [])
        ];
        return (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <h1 style={{ margin: 0, fontSize: '20px' }}>Organisation Settings</h1>
            <Tabs
              ariaLabel="Organisation Settings sections"
              items={settingsTabs}
              activeId={safeTab}
              onSelect={(id) =>
                setRoute({
                  view: 'org_settings',
                  tab: id as 'general' | 'connections' | 'billing' | 'management'
                })
              }
            />
            {safeTab === 'general' ? (
              <>
              <OrgSettingsGeneralPanel
                orgName={orgName ?? ''}
                orgLogoUrl={orgLogoUrl}
                generalSettings={orgGeneralSettings}
                orgLifecycle={orgLifecycle}
                isOffline={isOffline}
                stages={orgStageSettings}
                loading={orgStageSettingsLoading}
                onOpenOrgExport={() =>
                  setExportTarget({ scope: 'organisation', label: orgName ?? 'Organisation' })
                }
                onSaveGeneralInfo={async (payload) => {
                  if (!orgId) return;
                  const updated = await webApiClient.updateOrgGeneralSettings(orgId, { ...payload });
                  const g = (updated as { general?: Partial<OrgGeneralSettingsData> }).general;
                  const nextLogo = g && 'logoUrl' in g ? (g.logoUrl ?? null) : payload.logoUrl;
                  const nextName = g?.displayName ?? payload.displayName;
                  setOrgLogoUrl(nextLogo);
                  setOrgName(nextName);
                  setBootstrap((prev) =>
                    prev && prev.activeMembership
                      ? {
                          ...prev,
                          activeMembership: {
                            ...prev.activeMembership,
                            orgName: nextName,
                            orgLogoUrl: nextLogo
                          }
                        }
                      : prev
                  );
                  setOrgGeneralSettings({
                    displayName: nextName,
                    logoUrl: nextLogo,
                    website: g?.website ?? payload.website,
                    contactEmail: g?.contactEmail ?? payload.contactEmail,
                    phoneNumber: g?.phoneNumber ?? payload.phoneNumber,
                    address: g?.address ?? payload.address
                  });
                  const existingHint = loadOfflineSessionHint();
                  if (existingHint && existingHint.orgId === orgId) {
                    saveOfflineSessionHint({ ...existingHint, orgName: nextName, orgLogoUrl: nextLogo });
                  }
                }}
                onSaveStages={saveStudioStages}
              />
              <ChatOrgSettingsPanel readOnly={isOffline || orgLifecycle !== 'active'} />
              </>
            ) : safeTab === 'connections' ? (
              <StorageConnectionsPanel
                overview={storageOverview}
                isDesktop={Boolean(desktopBridge)}
                loading={orgConnectionsLoading && orgManagedConnections.length === 0}
                organisationConnections={orgManagedConnections}
                readOnly={orgLifecycle !== 'active'}
                isOffline={isOffline}
                onConnect={async (provider) => {
                  await desktopBridge!.connectStorage({ provider });
                  await refreshStorageOverview();
                }}
                onReconnect={async (locationId) => {
                  const checked = await desktopBridge!.recheckStorage({ locationId });
                  await refreshStorageOverview();
                  if (checked.state === 'unavailable') throw new Error(`${checked.name} still cannot be reached. Check that this computer is connected to it.`);
                  if (checked.state === 'read_only') throw new Error(`You can open files in ${checked.name}, but you cannot save there.`);
                }}
                onDisconnect={async (locationId) => {
                  await desktopBridge!.disconnectStorage({ locationId });
                  await refreshStorageOverview();
                }}
                onReconnectOrganisation={async (connectionId) => {
                  await webApiClient.reconnectSourceConnection(connectionId);
                  await refreshOrgSettingsData();
                }}
                onDisconnectOrganisation={async (connectionId) => {
                  await webApiClient.disconnectSourceConnection(connectionId);
                  await refreshOrgSettingsData();
                }}
              />
            ) : safeTab === 'billing' ? (
              <BillingSettings
                orgId={orgId!}
                role={role}
                isOffline={isOffline}
                isDesktop={Boolean(desktopBridge)}
                notice={accountNotice}
                onStatus={setOrgBillingStatus}
                onManageMembers={() => setRoute({ view: 'people' })}
              />
            ) : (
              <OrganisationManagement
                orgId={orgId!}
                orgName={orgName ?? ''}
                membershipId={membershipId!}
                isPrimaryOwner={isPrimaryOwner}
                isOffline={isOffline}
                readOnly={orgLifecycle !== 'active'}
                notice={accountNotice}
                onExport={() => setExportTarget({ scope: 'organisation', label: orgName ?? 'Organisation' })}
                onAuthorityChanged={reloadAuthority}
              />
            )}
          </section>
        );
      }

      case 'people':
        return orgId && membershipId ? (
          <PeopleWorkspace
            orgId={orgId}
            orgName={orgName ?? ''}
            orgLifecycle={orgLifecycle}
            currentMembershipId={membershipId}
            currentUserRole={role}
            isOffline={isOffline}
            actions={{
              listActiveMembers: (q) => webApiClient.listActiveMembers(q),
              getMemberDetails: (id) => webApiClient.getMemberDetails(id),
              updateMemberProfile: (id, payload) => webApiClient.updateMemberProfile(id, payload),
              listManageMembers: (q) => webApiClient.listManageMembers(q),
              listManageInvitations: (q) => webApiClient.listManageInvitations(q),
              listFormerMembers: (q) => webApiClient.listFormerMembers(q),
              inviteMember: (email) => webApiClient.inviteMember(orgId, email),
              resendInvitation: (inviteId) => webApiClient.resendInvitation(orgId, inviteId),
              cancelInvitation: (inviteId) => webApiClient.cancelInvitation(orgId, inviteId),
              reinviteFormerMember: (id) => webApiClient.reinviteFormerMember(orgId, id),
              changeMemberRole: (id, nextRole) => webApiClient.changeMemberRole(orgId, id, nextRole),
              previewOffboarding: (id) => webApiClient.previewOffboarding(orgId, id),
              offboardMember: (id) => webApiClient.offboardMember(orgId, id),
              listTeams: (opts) => webApiClient.listTeams(opts),
              getTeamDetails: (teamId) => webApiClient.getTeamDetails(teamId),
              createTeam: (name) => webApiClient.createTeam(name),
              renameTeam: (teamId, name, expectedRevision) =>
                webApiClient.renameTeam(teamId, name, expectedRevision),
              previewTeamImpact: (teamId, body) => webApiClient.previewTeamImpact(teamId, body),
              addTeamMembers: (teamId, ids) => webApiClient.addTeamMembers(teamId, ids),
              removeTeamMember: (teamId, id, retainProjectIds) =>
                webApiClient.removeTeamMember(teamId, id, retainProjectIds),
              archiveTeam: (teamId) => webApiClient.archiveTeam(teamId),
              restoreTeam: (teamId) => webApiClient.restoreTeam(teamId)
            }}
            onMyProfileUpdated={(updated) => {
              setMyProfile(updated);
              setProfileName(updated.displayName);
              setProfileDesignation(updated.designation ?? '');
              setProfilePhone(updated.phone ?? '');
            }}
          />
        ) : null;

      case 'profile':
        return (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--cw-space-3)',
                flexWrap: 'wrap'
              }}
            >
              <h1 style={{ margin: 0, fontSize: '20px' }}>Profile</h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--cw-text-secondary)' }}>
                  Appearance
                </span>
                <AppearanceSwitcher value={appearance} onChange={setAppearance} />
              </div>
            </div>
            <Tabs
              ariaLabel="Profile sections"
              items={[
                { id: 'info', label: 'Profile Information' },
                { id: 'security', label: 'Account & Security' },
                { id: 'preferences', label: 'Preferences' }
              ]}
              activeId={route.tab}
              onSelect={(id) =>
                setRoute({ view: 'profile', tab: id as 'info' | 'security' | 'preferences' })
              }
            />
            {route.tab === 'info' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                <section
                  data-testid="profile-photo-section"
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    background: 'var(--cw-bg-surface)',
                    borderRadius: 'var(--cw-radius-lg)',
                    padding: 'var(--cw-space-5)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <strong style={{ fontSize: '15px' }}>Profile Photo</strong>
                  <ImageAssetPicker
                    kind="avatar"
                    label="Profile Photo"
                    currentUrl={myProfile?.avatarUrl ?? null}
                    canEdit={!isOffline && orgLifecycle === 'active'}
                    emptyHint="No profile photo set. Your initials appear in the global header."
                    testIdPrefix="profile-avatar"
                    onSave={async (nextAvatarUrl) => {
                      const updated = await webApiClient.updateMyProfile({
                        avatarUrl: nextAvatarUrl,
                        expectedProfileRevision: myProfile?.profileRevision
                      });
                      setMyProfile(updated);
                    }}
                  />
                </section>
                {profileError ? (
                  <div
                    role="alert"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--cw-radius-md)',
                      background: 'var(--cw-status-danger-bg)',
                      border: '1px solid var(--cw-status-danger-border)',
                      color: 'var(--cw-status-danger-text)',
                      fontSize: '13px'
                    }}
                  >
                    {profileError}
                  </div>
                ) : null}
                <StructuredFormWrapper
                  title="Profile Information"
                  editing={editingProfile}
                  saving={savingProfile}
                  canEdit={!isOffline && orgLifecycle === 'active'}
                  dirty={
                    draftName !== profileName ||
                    draftDesignation !== profileDesignation ||
                    draftPhone !== profilePhone
                  }
                  onStartEdit={() => {
                    setProfileError(null);
                    setDraftName(profileName);
                    setDraftDesignation(profileDesignation);
                    setDraftPhone(profilePhone);
                    setEditingProfile(true);
                  }}
                  onSave={() => {
                    if (!draftName.trim() || isOffline || orgLifecycle !== 'active') return;
                    setSavingProfile(true);
                    setProfileError(null);
                    void webApiClient
                      .updateMyProfile({
                        displayName: draftName.trim(),
                        designation: draftDesignation.trim() || null,
                        phone: draftPhone.trim() || null,
                        expectedProfileRevision: myProfile?.profileRevision
                      })
                      .then((updated) => {
                        setMyProfile(updated);
                        setProfileName(updated.displayName);
                        setProfileDesignation(updated.designation ?? '');
                        setProfilePhone(updated.phone ?? '');
                        setBootstrap((prev) =>
                          prev
                            ? { ...prev, account: { ...prev.account, displayName: updated.displayName } }
                            : prev
                        );
                        const existingHint = loadOfflineSessionHint();
                        if (existingHint) {
                          saveOfflineSessionHint({ ...existingHint, displayName: updated.displayName });
                        }
                        setEditingProfile(false);
                      })
                      .catch((err) => {
                        setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
                      })
                      .finally(() => setSavingProfile(false));
                  }}
                  onCancel={() => {
                    setProfileError(null);
                    setDraftName(profileName);
                    setDraftDesignation(profileDesignation);
                    setDraftPhone(profilePhone);
                    setEditingProfile(false);
                  }}
                >
                  {editingProfile ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
                      <TextField
                        label="Name"
                        required
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                      />
                      <TextField
                        label="Designation"
                        value={draftDesignation}
                        onChange={(e) => setDraftDesignation(e.target.value)}
                      />
                      <TextField
                        label="Phone"
                        value={draftPhone}
                        onChange={(e) => setDraftPhone(e.target.value)}
                      />
                      <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                        <strong>Email:</strong> {userEmail} (managed in Account & Security)
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px' }}>
                      <div><strong>Name:</strong> {profileName}</div>
                      <div><strong>Designation:</strong> {profileDesignation || '—'}</div>
                      <div><strong>Phone:</strong> {profilePhone || '—'}</div>
                      <div><strong>Email:</strong> {userEmail}</div>
                    </div>
                  )}
                </StructuredFormWrapper>

                <section
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    background: 'var(--cw-bg-surface)',
                    borderRadius: 'var(--cw-radius-lg)',
                    padding: 'var(--cw-space-5)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    fontSize: '14px'
                  }}
                >
                  <strong style={{ fontSize: '15px' }}>Organisation Information (Read-only)</strong>
                  <div><strong>Extension:</strong> {myProfile?.extension || '—'}</div>
                  <div><strong>Employee ID:</strong> {myProfile?.employeeId || '—'}</div>
                  <div>
                    <strong>Teams:</strong>{' '}
                    {myProfile && myProfile.teams.length > 0
                      ? myProfile.teams.map((t) => t.name).join(', ')
                      : 'None'}
                  </div>
                </section>
              </div>
            ) : route.tab === 'preferences' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                <GuidePreferencesPanel
                  onboarding={onboarding.state}
                  isOffline={isOffline}
                  error={onboarding.error}
                  onToggle={(enabled) => {
                    onboarding.update({ enabled });
                    if (!enabled) setGuideOpen(false);
                  }}
                  onRestart={restartGuide}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
                  <strong style={{ fontSize: '14px' }}>Appearance</strong>
                  <AppearanceSwitcher value={appearance} onChange={setAppearance} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }} data-testid="home-layout-preference">
                  <strong style={{ fontSize: '14px' }}>Home Layout</strong>
                  <div role="radiogroup" aria-label="Home layout" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {(
                      [
                        { id: 'current', label: '01 Current Home' },
                        { id: 'split_launcher', label: '02 Split Launcher' },
                        { id: 'adaptive_home', label: '03 Adaptive Home' }
                      ] as const
                    ).map((opt) => (
                      <Button
                        key={opt.id}
                        size="sm"
                        variant={homeLayout === opt.id ? 'primary' : 'secondary'}
                        role="radio"
                        aria-checked={homeLayout === opt.id}
                        data-testid={`home-layout-option-${opt.id}`}
                        onClick={() => setHomeLayout(opt.id)}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
                {import.meta.env.DEV ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
                    <strong style={{ fontSize: '14px' }}>Development Demo Data</strong>
                    <div>
                      <Button
                        size="sm"
                        variant="secondary"
                        data-testid="dev-seed-demo-btn"
                        onClick={() => {
                          void populateDevDemoData(orgId).then((res) => {
                            window.alert(`Populated demo data: ${JSON.stringify(res)}`);
                            window.location.reload();
                          });
                        }}
                      >
                        Populate 10+ Demo Items Across All Sections
                      </Button>
                    </div>
                  </div>
                ) : null}
                {accountIdState ? (
                  <section aria-labelledby="shortcut-preferences-title" data-testid="shortcut-preferences">
                    <h2 id="shortcut-preferences-title" style={{ fontSize: '14px' }}>Keyboard shortcuts</h2>
                    <p style={{ margin: '0 0 var(--cw-space-2)', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      Change a key, or choose Disabled to turn a shortcut off. A key already in use shows which command has it, so two commands never share one.
                    </p>
                    <Input
                      ref={(field) => { shortcutSearchRef.current = field?.input ?? null; }}
                      type="search"
                      aria-label="Search shortcuts"
                      placeholder="Search shortcuts"
                      value={shortcutQuery}
                      onChange={(event) => setShortcutQuery(event.target.value)}
                      style={{ width: 'min(100%, 320px)', marginBottom: 'var(--cw-space-3)', padding: '6px 10px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-control)', background: 'var(--cw-bg-surface)', color: 'var(--cw-text-primary)', font: 'inherit' }}
                    />
                    {shortcutPreferenceError ? <p role="alert">Could not save this shortcut. Choose an available key and try again.</p> : null}
                    {(Object.keys(workspaceShortcuts) as WorkspaceShortcut[]).filter((command) => {
                      const needle = shortcutQuery.trim().toLowerCase();
                      return !needle || `${workspaceShortcuts[command].label} ${workspaceShortcuts[command].scope} ${workspaceShortcutLabel(command)}`.toLowerCase().includes(needle);
                    }).map((command) => (
                      <div key={command} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)', alignItems: 'center', marginBottom: 'var(--cw-space-2)' }}>
                        <label htmlFor={`shortcut-${command}`} style={{ minWidth: '240px' }}>{workspaceShortcuts[command].label}</label>
                        <Select style={{ minWidth: 120 }}
                          id={`shortcut-${command}`}
                          value={currentShortcutKey(command) ?? ''}
                          onChange={(value: string) => {
                            const key = workspaceShortcutKeys.find((candidate) => candidate === value);
                            setShortcutPreferenceError(!shortcutPreferences.assign(command, key ?? null));
                          }}
                        >
                          <Select.Option value="">Disabled</Select.Option>
                          {workspaceShortcutKeys.map((key) => {
                            const owner = (Object.keys(workspaceShortcuts) as WorkspaceShortcut[])
                              .find((other) => other !== command && currentShortcutKey(other) === key);
                            return (
                              <Select.Option key={key} value={key} disabled={Boolean(owner)}>
                                {/Mac/.test(navigator.platform) ? 'Option' : 'Alt'}+Shift+{key}{owner ? ` (used by ${workspaceShortcuts[owner].label})` : ''}
                              </Select.Option>
                            );
                          })}
                        </Select>
                        <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{workspaceShortcuts[command].scope}</span>
                      </div>
                    ))}
                    {(() => {
                      const needle = shortcutQuery.trim().toLowerCase();
                      const fixedMatches = fixedShortcuts.filter((shortcut) =>
                        !needle || `${shortcut.label} ${shortcut.windows} ${shortcut.mac} ${shortcut.scope}`.toLowerCase().includes(needle));
                      return fixedMatches.length ? (
                    <>
                    <h3 style={{ fontSize: '13px', margin: 'var(--cw-space-4) 0 var(--cw-space-2)' }}>Fixed keys</h3>
                    <ul style={{ listStyle: 'none', margin: '0 0 var(--cw-space-3)', padding: 0, display: 'grid', gap: '6px', fontSize: '13px' }}>
                      {fixedMatches.map((shortcut) => (
                        <li key={shortcut.label}>
                          <strong style={{ fontWeight: 500 }}>{shortcut.label}</strong>{' '}
                          <kbd>{/Mac/.test(navigator.platform) ? shortcut.mac : shortcut.windows}</kbd>
                          <span style={{ color: 'var(--cw-text-secondary)' }}> · {shortcut.scope}</span>
                        </li>
                      ))}
                    </ul>
                    </>
                      ) : null;
                    })()}
                    <Button size="sm" onClick={() => setShortcutPreferenceError(!shortcutPreferences.reset())}>
                      Reset shortcuts to defaults
                    </Button>
                  </section>
                ) : null}
                <ProfileNotificationPreferencesPanel />
                {chatClient ? <ChatPreferences client={chatClient} /> : null}
                {persistenceDiag ? (
                  <ContextualState
                    kind="partial"
                    title="Offline work on this device"
                    message={persistenceDiag.indexedDbSupported ? persistenceDiag.limitationNote : 'This browser cannot keep offline work. Stay online, or use the desktop app.'}
                  />
                ) : null}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                {orgId ? <OwnershipRequests orgId={orgId} orgName={orgName ?? 'this Organisation'} isOffline={isOffline} onAccepted={reloadAuthority} /> : null}
                <AccountSecurity
                  email={userEmail}
                  roleLabel={role === 'owner' ? (isPrimaryOwner ? 'Primary Owner' : 'Owner') : role === 'admin' ? 'Admin' : 'Member'}
                  orgName={orgName}
                  isPrimaryOwner={isPrimaryOwner}
                  isOffline={isOffline}
                  methods={signInMethods}
                  desktop={desktopBridge}
                  notice={accountNotice}
                  startProviderProof={startProviderProof}
                  onAccountChanged={async () => {
                    const fresh = await webApiClient.getBootstrap();
                    setBootstrap(fresh);
                    setUserEmail(fresh.account.canonicalEmail);
                    setProfileProviderIdentity(fresh.account.providerIdentity ?? null);
                  }}
                  onLeaveOrg={orgId ? () => { setLeaveOrgError(null); setLeaveOrgConfirmOpen(true); } : undefined}
                  onOpenPersonalExport={() => setExportTarget({ scope: 'personal', label: userEmail })}
                  onOpenOwnership={() => setRoute({ view: 'org_settings', tab: 'management' })}
                  onOpenConnections={role === 'member' ? undefined : () => setRoute({ view: 'org_settings', tab: 'connections' })}
                  onAccountDeleted={() => handleSignOut()}
                />
                {leaveOrgError ? (
                  <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
                    {leaveOrgError}
                  </div>
                ) : null}

                <ConfirmDialog
                  open={leaveOrgConfirmOpen}
                  title={`Leave ${orgName ?? 'Organisation'}?`}
                  consequence="Your active access to Projects, Teams, and workspace data will end immediately. Historical attribution and shared Projects remain untouched, and your personal Creative Work OS account stays active."
                  confirmLabel={`Leave ${orgName ?? 'Organisation'}`}
                  destructive
                  onCancel={() => setLeaveOrgConfirmOpen(false)}
                  onConfirm={() => {
                    if (!orgId) return;
                    setLeaveOrgConfirmOpen(false);
                    setLeaveOrgError(null);
                    void (async () => {
                      try {
                        await webApiClient.leaveOrganisation(orgId);
                        if (desktopBridge) {
                          await desktopBridge.lockLocalSession().catch(() => undefined);
                        } else {
                          await clearBrowserOfflineDataOnSignOut().catch(() => undefined);
                        }
                        setMyProfile(null);
                        setConsolidatedNotices(null);
                        setThreadsByScope({});
                        setActiveThreadIdByScope({});
                        setAskOpen(false);
                        clearOfflineSessionHint();

                        setMembershipId(null);
                        const freshBoot = await webApiClient.getBootstrap();
                        await applyBootstrap(freshBoot, null);
                      } catch (err) {
                        setLeaveOrgError(
                          err instanceof Error ? err.message : 'Unable to leave Organisation right now.'
                        );
                      }
                    })();
                  }}
                />
              </div>
            )}
          </section>
        );

      case 'help': {
        const needle = helpSearchQuery.trim().toLowerCase();
        const shortcutTopics: HelpTopic[] = (Object.keys(workspaceShortcuts) as WorkspaceShortcut[]).map((id) => {
          const { label, scope } = workspaceShortcuts[id];
          const creates = id.startsWith('create');
          return {
            id,
            category: 'Keyboard Shortcuts',
            title: label,
            summary: currentShortcutKey(id) ? `Press ${workspaceShortcutLabel(id)} in ${scope} when this action is available.${creates ? ' On touch devices, use the New button on the same page.' : ''}` : `This shortcut is disabled. Change it in Profile → Preferences, or use the visible controls in ${scope}.`
          };
        });
        const topics = orgLifecycle === 'restricted' ? HELP_GUIDE_TOPICS : [...HELP_GUIDE_TOPICS, ...shortcutTopics];
        const visibleTopics = topics.filter((topic) => {
          if (topic.roles && !topic.roles.includes(role)) return false;
          if (!needle) return true;
          return (
            topic.title.toLowerCase().includes(needle) ||
            topic.summary.toLowerCase().includes(needle) ||
            topic.category.toLowerCase().includes(needle)
          );
        });
        return (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <h1 style={{ margin: 0, fontSize: '20px' }}>Help & Guides</h1>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              Optional, reopenable guidance for MVP workflows in Creative Work OS. Guide topics never block workspace entry or change permissions.
            </p>
            <div>
              <Button variant="secondary" size="sm" data-testid="help-restart-guide" disabled={!onboarding.state || isOffline} onClick={restartGuide}>
                Restart the guide
              </Button>
            </div>
            <div style={{ maxWidth: '420px' }}>
              <TextField
                label="Search Help & Guides"
                placeholder="Filter help topics (e.g. storage, projects, search)..."
                value={helpSearchQuery}
                onChange={(e) => setHelpSearchQuery(e.target.value)}
              />
            </div>
            {visibleTopics.length === 0 ? (
              <ContextualState
                kind="empty"
                title="No matching help topics"
                message="Try another keyword or clear the filter to browse all shipped topics."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
                {visibleTopics.map((topic) => (
                  <article
                    key={topic.id}
                    style={{
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: 'var(--cw-radius-lg)',
                      background: 'var(--cw-bg-surface)',
                      padding: 'var(--cw-space-4)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cw-text-muted)', textTransform: 'uppercase' }}>
                      {topic.category}
                    </span>
                    <strong style={{ fontSize: '15px' }}>{topic.title}</strong>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>{topic.summary}</p>
                    {topic.targetRoute && topic.targetLabel ? (
                      <div style={{ marginTop: '4px' }}>
                        <Button variant="secondary" size="sm" onClick={() => setRoute(topic.targetRoute!)}>
                          {topic.targetLabel}
                        </Button>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        );
      }

      case 'library': {
        const editableProjOptions = projects
          .filter((p) => p.lifecycle === 'active' && (p.effectiveAccess === 'edit' || p.effectiveAccess === 'full'))
          .map((p) => ({ projectId: p.id, projectName: p.name }));
        const orgCtxId = orgId ?? '11111111-1111-4111-8111-111111111111';
        return (
          <LibraryView
            scope="organisation_library"
            hasDesktopCompanion={Boolean(desktopBridge)}
            loadState={listState('library')}
            title="Library"
            orgRole={role}
            orgLifecycle={orgLifecycle}
            isOffline={isOffline}
            entries={orgLibraryEntries}
            connections={orgLibraryConnections}
            preferences={orgLibraryPrefs}
            editableProjects={editableProjOptions}
            pinnedEntryIds={pinnedSourceEntryIds}
            onTogglePinEntry={(entry, currentlyPinned) =>
              handleToggleQuickAccessPin({
                targetKind: 'organisation_library_item',
                targetId: entry.inclusionId,
                projectId: null,
                label: entry.displayName,
                currentlyPinned
              })
            }
            onUpdatePreferences={async (patch) => {
              setOrgLibraryPrefs((prev) => ({ ...prev, ...patch }));
              if (!isOffline) {
                const saved = await webApiClient
                  .updateLibraryPreferences('organisation_library', patch)
                  .catch(() => null);
                if (saved) setOrgLibraryPrefs(saved);
              }
            }}
            onReload={(incHidden) => refreshOrgLibrary(incHidden)}
            onAddFiles={async () => {
              if (!desktopBridge) return;
              const picked = await desktopBridge.selectSourceFiles(orgCtxId);
              if (picked.cancelled) return;
              for (const ticket of picked.tickets) {
                await desktopBridge.connectSource({
                  selectionToken: ticket.selectionToken,
                  contextId: orgCtxId,
                  sectionScope: 'organisation_library',
                  scopeOwnership: 'organisation'
                });
              }
              await refreshOrgLibrary();
            }}
            onAddFolder={async () => {
              if (!desktopBridge) return;
              const picked = await desktopBridge.selectSourceFolder(orgCtxId);
              if (picked.cancelled || !picked.selectionToken) return;
              await desktopBridge.connectSource({
                selectionToken: picked.selectionToken,
                contextId: orgCtxId,
                sectionScope: 'organisation_library',
                scopeOwnership: 'organisation'
              });
              await refreshOrgLibrary();
            }}
            onNewFolder={async ({ destinationConnectionId, parentIdentityId, folderName }) => {
              if (!desktopBridge) return;
              const prepared = await desktopBridge.prepareFileAction({
                operation: 'create_folder',
                sourceIdentityId: parentIdentityId ?? crypto.randomUUID(),
                destinationConnectionId,
                targetName: folderName,
                collisionPolicy: 'keep_both'
              });
              await desktopBridge.executeFileAction({
                preparedActionId: prepared.preparedActionId,
                confirmationId: prepared.confirmationId
              });
              await refreshOrgLibrary();
            }}
            onOpenFile={async (entry) => {
              if (desktopBridge) {
                await desktopBridge.openVerifiedSource({
                  sourceIdentityId: entry.physicalIdentityId,
                  contextId: orgCtxId
                });
              }
            }}
            onSaveDescription={async ({ entry, description }) => {
              await webApiClient.updateInclusionMetadata(entry.inclusionId, {
                description,
                expectedRevision: entry.descriptionRowRevision
              });
              await refreshOrgLibrary();
            }}
            onCopyToProject={async ({ entry, destinationProjectId, destinationSectionScope, destinationConnectionId, targetName }) => {
              if (!desktopBridge) return;
              const prepared = await desktopBridge.prepareFileAction({
                operation: 'copy',
                sourceIdentityId: entry.physicalIdentityId,
                destinationConnectionId,
                targetName,
                collisionPolicy: 'keep_both'
              });
              await desktopBridge.executeFileAction({
                preparedActionId: prepared.preparedActionId,
                confirmationId: prepared.confirmationId
              });
              const phys = await webApiClient.registerPhysicalIdentity({
                providerKind: entry.providerKind,
                providerObjectId: `copy:${crypto.randomUUID()}:${targetName}`,
                lastVerifiedName: targetName,
                isDirectory: entry.isDirectory
              });
              await webApiClient.copyLibraryToProject({
                sourceInclusionId: entry.inclusionId,
                destinationProjectId,
                destinationSectionScope,
                destinationConnectionId,
                newPhysicalIdentityId: phys.physicalIdentityId ?? phys.identityId ?? phys.id ?? '',
                displayName: targetName
              });
              await refreshOrgLibrary();
            }}
            onRenameEntry={async ({ entry, targetName, collisionPolicy, confirmReplace }) => {
              if (!desktopBridge) return;
              const prepared = await desktopBridge.prepareFileAction({
                operation: 'rename',
                sourceIdentityId: entry.physicalIdentityId,
                destinationConnectionId: entry.connectionId,
                targetName,
                collisionPolicy,
                confirmReplace
              });
              await desktopBridge.executeFileAction({
                preparedActionId: prepared.preparedActionId,
                confirmationId: prepared.confirmationId
              });
              await refreshOrgLibrary();
            }}
            onMoveOrCopyEntry={async ({ operation, entry, destinationConnectionId, destinationFolderId, targetName, collisionPolicy, confirmReplace }) => {
              if (!desktopBridge) return;
              const prepared = await desktopBridge.prepareFileAction({
                operation,
                sourceIdentityId: entry.physicalIdentityId,
                destinationConnectionId,
                destinationFolderIdentityId: destinationFolderId,
                targetName,
                collisionPolicy,
                confirmReplace
              });
              await desktopBridge.executeFileAction({
                preparedActionId: prepared.preparedActionId,
                confirmationId: prepared.confirmationId
              });
              await refreshOrgLibrary();
            }}
            onRemoveInclusion={async (inclusionId) => {
              await webApiClient.removeSourceInclusion(inclusionId);
              await refreshOrgLibrary();
            }}
            onSetVisibility={async (inclusionId, hidden) => {
              await webApiClient.setInclusionVisibility(inclusionId, hidden);
              await refreshOrgLibrary();
            }}
            onDeleteFromStorage={async (entry) => {
              if (!desktopBridge) return;
              const prepared = await desktopBridge.prepareFileAction({
                operation: 'delete_from_storage',
                sourceIdentityId: entry.physicalIdentityId,
                destinationConnectionId: entry.connectionId,
                targetName: entry.displayName,
                collisionPolicy: 'keep_both',
                confirmDeleteFromStorage: true
              });
              await desktopBridge.executeFileAction({
                preparedActionId: prepared.preparedActionId,
                confirmationId: prepared.confirmationId
              });
              await refreshOrgLibrary();
            }}
            onDisconnectSource={async (connectionId) => {
              await webApiClient.disconnectSourceConnection(connectionId);
              await refreshOrgLibrary();
            }}
            onReconnectSource={async (connectionId) => {
              await webApiClient.reconnectSourceConnection(connectionId);
              await refreshOrgLibrary();
            }}
            onLocateSource={async (sourceIdentityId, confirmUseAsReplacement) => {
              if (!desktopBridge) return;
              const picked = await desktopBridge.selectSourceFiles(orgCtxId);
              if (picked.cancelled || picked.tickets.length === 0) return;
              await desktopBridge.locateSource({
                sourceIdentityId,
                selectionToken: picked.tickets[0]!.selectionToken,
                confirmUseAsReplacement
              });
              await refreshOrgLibrary();
            }}
            onDiscardDisconnectedMetadata={async (inclusionId) => {
              await webApiClient.discardInclusionMetadata(inclusionId);
              await refreshOrgLibrary();
            }}
          />
        );
      }

      case 'contacts': {
        return (
          <ContactsWorkspace
            loadState={listState('contacts')}
            onReload={() => reloadList('contacts', refreshContactsDirectory)}
            orgRole={role}
            orgLifecycle={orgLifecycle}
            people={contactPeople}
            archivedPeople={archivedContactPeople}
            companies={contactCompanies}
            archivedCompanies={archivedContactCompanies}
            selectedPersonDetails={selectedPersonDetails}
            selectedCompanyDetails={selectedCompanyDetails}
            onSelectPerson={async (personId) => {
              setSelectedCompanyDetails(null);
              const details = await webApiClient.getPersonContactDetails(personId);
              setSelectedPersonDetails(details);
            }}
            onSelectCompany={async (companyId) => {
              setSelectedPersonDetails(null);
              const details = await webApiClient.getCompanyContactDetails(companyId);
              setSelectedCompanyDetails(details);
            }}
            onClearSelection={() => {
              setSelectedPersonDetails(null);
              setSelectedCompanyDetails(null);
            }}
            onCreatePerson={async (input) => {
              await webApiClient.createPersonContact(input);
              await refreshContactsDirectory();
            }}
            onUpdatePerson={async (personId, input) => {
              await webApiClient.updatePersonContact(personId, input);
              await refreshContactsDirectory();
              if (selectedPersonDetails?.person.id === personId) {
                setSelectedPersonDetails(await webApiClient.getPersonContactDetails(personId));
              }
            }}
            onArchivePerson={async (personId) => {
              await webApiClient.archivePersonContact(personId);
              await refreshContactsDirectory();
              if (selectedPersonDetails?.person.id === personId) {
                setSelectedPersonDetails(await webApiClient.getPersonContactDetails(personId));
              }
            }}
            onRestorePerson={async (personId) => {
              await webApiClient.restorePersonContact(personId);
              await refreshContactsDirectory();
              if (selectedPersonDetails?.person.id === personId) {
                setSelectedPersonDetails(await webApiClient.getPersonContactDetails(personId));
              }
            }}
            onDeletePerson={async (personId) => {
              await webApiClient.deletePersonContact(personId);
              await refreshContactsDirectory();
            }}
            onCreateCompany={async (input) => {
              await webApiClient.createCompanyContact(input);
              await refreshContactsDirectory();
            }}
            onUpdateCompany={async (companyId, input) => {
              await webApiClient.updateCompanyContact(companyId, input);
              await refreshContactsDirectory();
              if (selectedCompanyDetails?.company.id === companyId) {
                setSelectedCompanyDetails(await webApiClient.getCompanyContactDetails(companyId));
              }
            }}
            onArchiveCompany={async (companyId) => {
              await webApiClient.archiveCompanyContact(companyId);
              await refreshContactsDirectory();
              if (selectedCompanyDetails?.company.id === companyId) {
                setSelectedCompanyDetails(await webApiClient.getCompanyContactDetails(companyId));
              }
            }}
            onRestoreCompany={async (companyId) => {
              await webApiClient.restoreCompanyContact(companyId);
              await refreshContactsDirectory();
              if (selectedCompanyDetails?.company.id === companyId) {
                setSelectedCompanyDetails(await webApiClient.getCompanyContactDetails(companyId));
              }
            }}
            onDeleteCompany={async (companyId) => {
              await webApiClient.deleteCompanyContact(companyId);
              await refreshContactsDirectory();
            }}
            onOpenProjectContacts={(projectId) => {
              setRoute({ view: 'project', projectId, destination: 'contacts', dashboardOpen: false });
            }}
            duplicates={{
              flags: duplicateFlags,
              onFlag: async (contactKind, primaryContactId, duplicateContactId, reason) => {
                await webApiClient.flagDuplicateContact({ contactKind, primaryContactId, duplicateContactId, reason });
                await refreshContactsDirectory();
              },
              onDismissFlag: async (flagId) => {
                await webApiClient.dismissDuplicateFlag(flagId);
                await refreshContactsDirectory();
              },
              onLoadSide: async (kind, id): Promise<MergeSide> => {
                if (kind === 'person') {
                  const { person, projectsAssociated } = await webApiClient.getPersonContactDetails(id);
                  return { id, name: person.name, fields: { name: person.name, designation: person.designation }, projects: projectsAssociated };
                }
                const { company, projectsAssociated } = await webApiClient.getCompanyContactDetails(id);
                const { name, description, website, generalEmail, phone, address } = company;
                return { id, name, fields: { name, description, website, generalEmail, phone, address }, projects: projectsAssociated };
              },
              onMerge: async (contactKind, input) => {
                await webApiClient.mergeContacts({ contactKind, ...input });
                await refreshContactsDirectory();
              }
            }}
          />
        );
      }

      default:
        return (
          <ContextualState
            kind="empty"
            headingLevel={1}
            title={route.view.toUpperCase()}
            message="Workspace boundary active; full module workflows follow in subsequent implementation phases."
          />
        );
    }
  };

  const isSearchLoading = Boolean(
    askOpen && activeThread?.turns.some((t) => t.status === 'loading')
  );
  const effectiveActivePinId =
    route.view === 'library' || (route.view === 'project' && route.origin === 'my_work')
      ? activePinId
      : null;

  return (
    <LayoutContext.Provider value={layoutStore}>
    <ComposerAttachmentsContext.Provider value={composerAttachments}>
    <ReauthenticationProvider
      methods={signInMethods}
      desktop={desktopBridge}
      returnTo={route.view === 'org_settings' && (route.tab === 'management' || route.tab === 'billing') ? route.tab : 'security'}
      startProviderProof={startProviderProof}
    >
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <GlobalHeader
        orgName={orgName ?? ''}
        orgLogoUrl={orgLogoUrl}
        userAvatarUrl={myProfile?.avatarUrl}
        showPersistentTopNav={route.view !== 'home'}
        activeTopNav={activeTopNav}
        onNavigateTopNav={(dest) => {
          activeSearchControllerRef.current?.abort();
          setAskOpen(false);
          setActivePinId(null);
          if (dest === 'home') setRoute({ view: 'home' });
          if (dest === 'my_work') setRoute({ view: 'my_work', section: 'my_projects' });
          if (dest === 'projects') setRoute({ view: 'projects_browser' });
          if (dest === 'library') setRoute({ view: 'library' });
          if (dest === 'people') setRoute({ view: 'people' });
          if (dest === 'contacts') setRoute({ view: 'contacts' });
          if (dest === 'org_settings') setRoute({ view: 'org_settings', tab: 'general' });
        }}
        isOffline={isOffline}
        unreadNotificationsCount={unreadCount}
        notificationsOpen={notificationsOpen}
        onOpenNotifications={() => setNotificationsOpen((prev) => !prev)}
        userDisplayName={profileName}
        userProviderIdentity={profileProviderIdentity}
        userEmail={userEmail}
        userRole={role}
        orgLifecycle={orgLifecycle}
        onOpenProfile={() => setRoute({ view: 'profile', tab: 'info' })}
        onOpenSettings={() => setRoute({ view: 'profile', tab: 'preferences' })}
        appearance={appearance}
        onChangeAppearance={setAppearance}
        onOpenHelp={() => setRoute({ view: 'help' })}
        onSignOut={() => void handleSignOut()}
        sidebarOpen={route.view !== 'home' && sidebarOpen}
        onToggleMobileSidebar={toggleSidebar}
      />

      {notificationsOpen && (
        <div className="cw-panel" ref={panel} role="dialog" aria-label="Notifications">
          {notificationList(true)}
        </div>
      )}

      {route.view === 'home' ? (
          homeLayout === 'adaptive_home' ? (
            <AdaptiveHome
              role={role}
              orgName={orgName}
              orgLogoUrl={orgLogoUrl}
              orgLifecycle={orgLifecycle}
              preferredDisplayName={
                (myProfile as { preferredDisplayName?: string | null } | null)?.preferredDisplayName ?? null
              }
              userDisplayName={myProfile?.displayName || profileName || bootstrap?.account?.displayName || null}
              userEmail={userEmail}
              aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
              isSubmittingQuery={isSearchLoading}
              conversationActive={askOpen}
              belowSearch={homeGuideSlot}
              onActivateConversation={() => setAskOpen(true)}
              onCloseConversation={() => setAskOpen(false)}
              recentThreadTitle={scopeThreads[0]?.title ?? null}
              onResumeRecent={
                scopeThreads[0]
                  ? () => {
                      setActiveThreadIdByScope((prev) => ({ ...prev, home: scopeThreads[0]!.id }));
                      setAskOpen(true);
                    }
                  : undefined
              }
              onNavigate={(dest) => {
                if (askOpen) {
                  setCompanionMode(lastCompanionWidthRef.current);
                }
                setAskOpen(false);
                if (dest === 'my_work') setRoute({ view: 'my_work', section: 'my_projects' });
                if (dest === 'projects') setRoute({ view: 'projects_browser' });
                if (dest === 'library') setRoute({ view: 'library' });
                if (dest === 'chat') setRoute({ view: 'chat' });
                if (dest === 'people') setRoute({ view: 'people' });
                if (dest === 'contacts') setRoute({ view: 'contacts' });
                if (dest === 'org_settings' && (role === 'admin' || role === 'owner')) setRoute({ view: 'org_settings', tab: 'general' });
              }}
              onReviewSubscription={() => setRoute({ view: 'org_settings', tab: 'billing' })}
              onSubmitAskSearch={submitQuery}
              conversationContent={conversation}
              conversationScrollKey={`${activeThread?.id ?? 'none'}:${activeThread?.turns.length ?? 0}:${activeThread?.turns[activeThread.turns.length - 1]?.status ?? ''}`}
            />
          ) : homeLayout === 'split_launcher' ? (
            <SplitLauncherHome
              role={role}
              orgLifecycle={orgLifecycle}
              aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
              isSubmittingQuery={isSearchLoading}
              onNavigate={(dest) => {
                if (askOpen) {
                  setCompanionMode(lastCompanionWidthRef.current);
                }
                setAskOpen(false);
                if (dest === 'my_work') setRoute({ view: 'my_work', section: 'my_projects' });
                if (dest === 'projects') setRoute({ view: 'projects_browser' });
                if (dest === 'library') setRoute({ view: 'library' });
                if (dest === 'chat') setRoute({ view: 'chat' });
                if (dest === 'people') setRoute({ view: 'people' });
                if (dest === 'contacts') setRoute({ view: 'contacts' });
                if (dest === 'org_settings' && (role === 'admin' || role === 'owner')) setRoute({ view: 'org_settings', tab: 'general' });
              }}
              onSubmitAskSearch={submitQuery}
              conversationContent={<>{homeGuideSlot}{conversation}</>}
            />
          ) : askOpen ? (
            <main
              className="cw-home-conversation"
              style={{
                maxWidth: '960px',
                width: '100%',
                margin: '0 auto',
                padding: 'var(--cw-space-6) var(--cw-space-4)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--cw-space-4)'
              }}
            >
              {conversation}
              <AskSearchComposer
                variant="home"
                isSubmitting={isSearchLoading}
                aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
                onSubmitQuery={submitQuery}
              />
            </main>
          ) : (
            <HomeHub
              role={role}
              orgName={orgName}
              orgLogoUrl={orgLogoUrl}
              orgLifecycle={orgLifecycle}
              preferredDisplayName={
                (myProfile as { preferredDisplayName?: string | null } | null)?.preferredDisplayName ?? null
              }
              userDisplayName={myProfile?.displayName || profileName || bootstrap?.account?.displayName || null}
              userEmail={userEmail}
              aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
              recentThreadTitle={scopeThreads[0]?.title ?? null}
              onResumeRecent={
                scopeThreads[0]
                  ? () => {
                      setActiveThreadIdByScope((prev) => ({ ...prev, home: scopeThreads[0]!.id }));
                      setAskOpen(true);
                    }
                  : undefined
              }
              onNavigate={(dest) => {
                if (askOpen) {
                  setCompanionMode(lastCompanionWidthRef.current);
                }
                setAskOpen(false);
                if (dest === 'my_work') setRoute({ view: 'my_work', section: 'my_projects' });
                if (dest === 'projects') setRoute({ view: 'projects_browser' });
                if (dest === 'library') setRoute({ view: 'library' });
                if (dest === 'chat') setRoute({ view: 'chat' });
                if (dest === 'people') setRoute({ view: 'people' });
                if (dest === 'contacts') setRoute({ view: 'contacts' });
                if (dest === 'org_settings' && (role === 'admin' || role === 'owner')) setRoute({ view: 'org_settings', tab: 'general' });
              }}
              onReviewSubscription={() => setRoute({ view: 'org_settings', tab: 'billing' })}
              onSubmitAskSearch={submitQuery}
              belowSearch={homeGuideSlot}
            />
          )
      ) : (
      <NonHomeShell
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        mobile={mobile}
        fill={route.view === 'chat'}
        composerScope={route.view === 'project' ? 'project' : 'workspace'}
        composerSubmitting={isSearchLoading}
        aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
        activeSidebarSection={
          effectiveActivePinId
            ? null
            : route.view === 'my_work'
              ? route.section
              : route.view === 'project' && route.origin === 'my_work'
                ? 'my_projects'
                : null
        }
        onSelectSidebarSection={(section) => {
          setAskOpen(false);
          setActivePinId(null);
          setRoute({ view: 'my_work', section });
        }}
        myProjectsHierarchy={buildMyProjectsHierarchy()}
        selectedProjectId={
          effectiveActivePinId
            ? null
            : route.view === 'project' && route.origin === 'my_work'
              ? route.projectId
              : null
        }
        onSelectProject={openPersonalProject}
        quickAccessPins={userPins}
        activePinId={effectiveActivePinId}
        quickAccessStorageKey={membershipId ? `cwos-quick-access-${membershipId}` : undefined}
        onOpenQuickAccessItem={(pin) => void handleOpenQuickAccessItem(pin)}
        onUnpinQuickAccessItem={(pin) => void handleUnpinQuickAccessItem(pin)}
        onCopyQuickAccessLink={handleCopyQuickAccessLink}
        onReorderQuickAccess={(orderedPinIds) => void handleReorderQuickAccess(orderedPinIds)}
        orgLifecycle={orgLifecycle}
        role={role}
        onReviewSubscription={() => setRoute({ view: 'org_settings', tab: 'billing' })}
        onOpenChat={() => {
          activeSearchControllerRef.current?.abort();
          setAskOpen(false);
          setActivePinId(null);
          if (mobile) setDrawerOpen(false);
          setRoute({ view: 'chat' });
        }}
        chatActive={route.view === 'chat'}
        chatUnread={unreadChat}
        hideBottomAskSearch={true}
        onSubmitAskSearch={submitQuery}
        rightCompanion={
          companionMode === 'docked' || companionMode === 'expanded' ? (
            <PersistentAICompanionPanel
          scope={route.view === 'project' ? 'project' : 'workspace'}
              mode={companionMode}
              threadTitle={activeThread?.title ?? null}
              aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
              isSubmittingQuery={isSearchLoading}
              conversationContent={conversation}
              conversationScrollKey={`${activeThread?.id ?? 'none'}:${activeThread?.turns.length ?? 0}:${activeThread?.turns[activeThread.turns.length - 1]?.status ?? ''}`}
              onExpandToggle={() => {
                const next = companionMode === 'expanded' ? 'docked' : 'expanded';
                lastCompanionWidthRef.current = next;
                setCompanionMode(next);
              }}
              onMinimize={() => setCompanionMode('minimized')}
              onClose={() => setCompanionMode('closed')}
              onReopen={() => setCompanionMode(lastCompanionWidthRef.current)}
              onSubmitAskSearch={submitQuery}
            />
          ) : null
        }
      >
        {tipKey ? <PageTip text={PAGE_TIPS[tipKey]!} onClose={() => closeTip(tipKey)} /> : null}
        {renderMainNonHomeContent()}
      </NonHomeShell>
      )}

      {guideOpen && onboarding.state ? (
        <GuideCard
          steps={guideSteps}
          step={onboarding.state.step}
          onStep={(step) => { onboarding.update({ step }); openGuideStep(step); }}
          onFinish={() => endGuide('done')}
          onSkip={() => endGuide('skipped')}
          onClose={closeGuide}
        />
      ) : null}

      {/* Home has its own AI & Search field, so the button would only repeat it there. */}
      {companionMode === 'hidden' && route.view !== 'home' ? (
        <FloatingAISearch
          open={floatingAiOpen}
          onOpenChange={setFloatingAiOpen}
          mobile={mobile}
          aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
          isSubmittingQuery={isSearchLoading}
          conversationContent={conversation}
          onSubmitAskSearch={submitQuery}
        />
      ) : null}

      {route.view !== 'home' ? (
        <PersistentAICompanionFloating
          mode={companionMode}
          isProcessing={isSearchLoading}
          onReopen={() => setCompanionMode(lastCompanionWidthRef.current)}
        />
      ) : null}

      <ConfirmDialog
        open={archiveTargetId !== null}
        title={`Archive ${projects.find((p) => p.id === archiveTargetId)?.name ?? 'Project'}?`}
        consequence="It becomes read-only for everyone and moves to Archived. Files in your storage are not changed."
        confirmLabel="Archive Project"
        onCancel={() => setArchiveTargetId(null)}
        onConfirm={() => {
          if (archiveTargetId) void archiveProjectWithUndo(archiveTargetId);
          setArchiveTargetId(null);
        }}
      />

      <ConfirmDialog
        open={folderToMap !== null}
        title="Use this folder for the Project?"
        consequence={`${folderToMap?.path ?? ''} becomes the Project folder on this computer. Check that it holds the right files: Creative Work OS cannot compare it with the folder on the other computer.`}
        confirmLabel="Use this folder"
        onCancel={() => setFolderToMap(null)}
        onConfirm={() => {
          const target = folderToMap!;
          setFolderToMap(null);
          void desktopBridge?.connectSource({ selectionToken: target.selectionToken, contextId: target.projectId, sectionScope: 'work_space', scopeOwnership: 'organisation' })
            .then(() => refreshProjectWorkSpace(target.projectId))
            .catch((err) => setWorkSpaceActionError(err instanceof Error ? err.message : 'The folder could not be used. Try again.'));
        }}
      />

      <Dialog
        open={newProjectOpen}
        title="New Project"
        description="A Project is a real folder. Your files stay in it."
        onClose={() => setNewProjectOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const folder = effectiveProjectFolder(projectLocation, storageOverview);
            const trimmed = newProjectName.trim();
            if (!desktopBridge || !trimmed || folder?.state !== 'connected' || orgLifecycle === 'restricted' || newProjectSubmitting) return;
            const id = newProjectDraftId;
            const sectionId = newProjectSectionId || null;
            const subsectionId = sectionId && newProjectSubsectionId ? newProjectSubsectionId : null;
            setNewProjectSubmitting(true);
            setNewProjectError(null);
            void (async () => {
              try {
                await desktopBridge.createProjectInFolder({
                  projectId: id, name: trimmed, mode: projectLocation.mode, locationId: folder.locationId, sectionId, subsectionId
                });
                setProjects((prev) => [
                  {
                    id,
                    name: trimmed,
                    personallyInvolved: true,
                    sectionId,
                    subsectionId,
                    lifecycle: 'active',
                    effectiveAccess: 'full',
                    rowRevision: 0,
                    hierarchyRevision: 1,
                    syncState: 'pending_local'
                  },
                  ...prev.filter((existing) => existing.id !== id)
                ]);
                setNewProjectOpen(false);
                setRoute({ view: 'project', origin: 'projects', projectId: id, destination: 'work_space', dashboardOpen: false });
                // Send the queued Project now instead of waiting for the next periodic sync.
                if (!isOffline) void syncWorkspaceState();
              } catch (err) {
                setNewProjectError(err instanceof Error ? err.message : 'The Project could not be created. Try again.');
                void refreshStorageOverview();
              } finally {
                setNewProjectSubmitting(false);
              }
            })();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
        >
          {newProjectError ? <Alert type="error" showIcon role="alert" title={newProjectError} /> : null}
          <TextField
            label="Project name"
            required
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
          />
          {desktopBridge ? (
            <ProjectLocationFields
              overview={storageOverview}
              value={projectLocation}
              projectName={newProjectName}
              busy={choosingFolder || newProjectSubmitting}
              onChange={(next) => { setProjectLocation(next); setNewProjectError(null); }}
              onChooseFolder={() => {
                setChoosingFolder(true);
                setNewProjectError(null);
                void desktopBridge
                  .chooseProjectFolder({
                    mode: projectLocation.mode,
                    ...(projectLocation.storage === 'local_disk' ? {} : { connectionId: projectLocation.storage })
                  })
                  .then((choice) => {
                    if (choice.cancelled) return;
                    setProjectLocation((prev) => ({ ...prev, folder: choice.folder }));
                    if (projectLocation.mode === 'use_existing') setNewProjectName((prev) => prev.trim() ? prev : choice.folder.name);
                  })
                  .catch((err) => setNewProjectError(err instanceof Error ? err.message : 'The folder could not be opened. Try again.'))
                  .finally(() => setChoosingFolder(false));
              }}
            />
          ) : (
            <Alert
              type="info"
              showIcon
              data-testid="new-project-desktop-only"
              title="Create Projects in the desktop app"
              description="A browser cannot make folders on your computer. Open Creative Work OS on your computer and choose New Project there. The Project then appears here too."
            />
          )}
          {sections.length > 0 ? (
            <>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 500 }}>
                Section (optional)
                <Select
                  aria-label="Section (optional)"
                  value={newProjectSectionId}
                  onChange={(value: string) => {
                    setNewProjectSectionId(value);
                    setNewProjectSubsectionId('');
                  }}
                  style={{ minWidth: 120 }}
                >
                  <Select.Option value="">Ungrouped</Select.Option>
                  {sections.map((s) => (
                    <Select.Option key={s.id} value={s.id}>
                      {s.name}
                    </Select.Option>
                  ))}
                </Select>
              </label>
              {newProjectSectionId &&
              subsections.some((sub) => sub.sectionId === newProjectSectionId) ? (
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 500 }}>
                  Subsection (optional)
                  <Select
                    aria-label="Subsection (optional)"
                    value={newProjectSubsectionId}
                    onChange={(value: string) => setNewProjectSubsectionId(value)}
                    style={{ minWidth: 120 }}
                  >
                    <Select.Option value="">Direct in Section</Select.Option>
                    {subsections
                      .filter((sub) => sub.sectionId === newProjectSectionId)
                      .map((sub) => (
                        <Select.Option key={sub.id} value={sub.id}>
                          {sub.name}
                        </Select.Option>
                      ))}
                  </Select>
                </label>
              ) : null}
            </>
          ) : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setNewProjectOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              data-testid="confirm-new-project"
              disabled={newProjectSubmitting || choosingFolder || !newProjectName.trim() || !desktopBridge || effectiveProjectFolder(projectLocation, storageOverview)?.state !== 'connected'}
            >
              {newProjectSubmitting ? 'Creating…' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Dialog>

      {reminderDraft ? (
        <ReminderEditor reminder={null} draft={reminderDraft} people={schedulePeople} projects={taskProjects} fixedProjectId={null} actions={reminderActions} onClose={() => setReminderDraft(null)} />
      ) : null}
      <AddToBoardDialog
        record={boardRecord}
        onClose={() => setBoardRecord(null)}
        loadBoards={async () => (await webApiClient.listVisualBoards()).boards.filter((b) => b.lifecycle === 'active' && (b.accessLevel === 'owner' || b.accessLevel === 'edit'))}
        onNewBoard={() => { setBoardRecord(null); setRoute({ view: 'my_work', section: 'boards' }); }}
        onAdd={async (boardId, record) => {
          const { items } = await webApiClient.getVisualBoardWorkspace(boardId);
          if (items.some((item) => item.sourceTargetId === record.targetId)) return 'already_there';
          // Below everything else, so it covers nothing.
          const y = Math.max(0, ...items.filter((item) => !item.inUnsorted && !item.parentColumnId).map((item) => item.y + (item.height ?? 160))) + 40;
          await webApiClient.createVisualBoardItem(boardId, {
            kind: 'cwos_record', x: 80, y: Math.round(y), sourceTargetKind: record.targetKind, sourceTargetId: record.targetId, sourceProjectId: record.projectId,
            payload: { label: record.label, targetKind: record.targetKind }
          });
          return 'added';
        }}
      />
      <ExportDialog target={exportTarget} onClose={() => setExportTarget(null)} />

      <OwnerExpiryReminderModal
        reminder={
          orgId && accountIdState
            ? evaluateOwnerExpiryReminder({
                role,
                orgId,
                accountId: accountIdState,
                orgLifecycle,
                expiresAtIso:
                  orgBillingStatus?.entitlementVerifiedThrough ??
                  ownerEntitlementExpiresAt ??
                  ownerTrialEndsAt,
                isTrial: Boolean(
                  ownerTrialEndsAt &&
                    (!ownerEntitlementExpiresAt || ownerTrialEndsAt === ownerEntitlementExpiresAt)
                ),
                dismissedKeys: dismissedExpiryKeys
              })
            : null
        }
        orgName={orgName ?? 'Your Organisation'}
        onDismiss={() => {
          if (!orgId || !accountIdState) return;
          const active = evaluateOwnerExpiryReminder({
            role,
            orgId,
            accountId: accountIdState,
            orgLifecycle,
            expiresAtIso:
              orgBillingStatus?.entitlementVerifiedThrough ??
              ownerEntitlementExpiresAt ??
              ownerTrialEndsAt,
            dismissedKeys: dismissedExpiryKeys
          });
          if (!active) return;
          setDismissedExpiryKeys((prev) => {
            if (prev.includes(active.dismissalKey)) return prev;
            const next = [...prev, active.dismissalKey];
            try {
              localStorage.setItem('cwos-dismissed-expiry-reminders', JSON.stringify(next));
            } catch {
              // Optional preference
            }
            return next;
          });
        }}
        onManageSubscription={() => {
          if (orgId && accountIdState) {
            const active = evaluateOwnerExpiryReminder({
              role,
              orgId,
              accountId: accountIdState,
              orgLifecycle,
              expiresAtIso:
                orgBillingStatus?.entitlementVerifiedThrough ??
                ownerEntitlementExpiresAt ??
                ownerTrialEndsAt,
              dismissedKeys: dismissedExpiryKeys
            });
            if (active) {
              setDismissedExpiryKeys((prev) => {
                if (prev.includes(active.dismissalKey)) return prev;
                const next = [...prev, active.dismissalKey];
                try {
                  localStorage.setItem('cwos-dismissed-expiry-reminders', JSON.stringify(next));
                } catch {
                  // Optional preference
                }
                return next;
              });
            }
          }
          setAskOpen(false);
          setRoute({ view: 'org_settings', tab: 'billing' });
        }}
      />
      {fileRequest && desktopBridge && orgId && askCapabilities ? (
        <WorkspaceFilePicker
          bridge={desktopBridge}
          orgId={orgId}
          projects={taskProjects}
          initialProjectId={route.view === 'project' ? route.projectId : null}
          accept={askCapabilities.accept}
          request={fileRequest}
          onClose={() => setFileRequest(null)}
        />
      ) : null}
    </div>
    </ReauthenticationProvider>
    </ComposerAttachmentsContext.Provider>
    </LayoutContext.Provider>
  );
};
