import { CommonTrashView } from './account/CommonTrashView';
import { ChatDestination } from './chat/ChatDestination';
import { ChatOrgSettingsPanel, ChatPreferences } from './chat/ChatSettingsPanels';
import { createChatClient } from './chat/chatClient';
import { HelpPage } from './help/HelpPage';
import { starterPrompts } from './ask/starterPrompts';
import { helpPageOf, inOthers, isSettingsRoute, pageOfRoute, pathOfRoute, routeOfPath, type OrgSettingsTab, type ProfileTab, type WorkspaceRoute } from './routes';
import { listAllSourceEntries } from './api/sourceEntries';
import { ACCESS_PAGE, SERVER_AWAY, lastSeen } from './offline/lastSeen';
import { findHelp } from './help/askHelp';
import { readPreview } from './files/preview';
import { isPhoneApp, PHONE_RETURN, signInOnPhone } from './phoneSignIn';
import { createInsideReader, type FilesHere } from './files/insideFiles';
import { runFileAction } from './api/runFileAction';
import { fromServerFile, mergeSectionFiles, type SectionConnection, type SectionFile, type ServerSection } from './api/sectionFiles';
import { AttachFromWorkspace } from './ask/AttachFromWorkspace';
import { kindName, rankResults, ResultIcon } from './ask/searchResults';
import { currentShortcutKey, invokeWorkspaceShortcut, useAccountWorkspaceShortcuts, useTemporaryOverlay, useWorkspaceShortcut, fixedShortcuts, workspaceShortcutLabel, workspaceShortcuts, type WorkspaceShortcut } from '@cwos/ui';
import {
  ConversationThread,
  ConversationTurn,
  projectOfThread,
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
  buildLibraryTree,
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
  evaluateOwnerExpiryReminder,
  sanitizeProtectedDeepLinkPath,
  stripRichTextToPlainText
} from '@cwos/domain';
import {
  AppearanceSwitcher,
  MotionPreferenceToggle,
  AskSearchComposer,
  AppearanceMode,
  AuthEntryView,
  TermsAcceptanceView,
  GuideCard,
  GuidePreferencesPanel,
  HomeGuideSlot,
  PAGE_TIPS,
  PageTip,
  focusHeaderSearch,
  useProvideHeaderSearch,
  guideStepsFor,
  AiSearchPill,
  AiSearchWindow,
  aiSessionReducer,
  ComposerServicesContext,
  EMPTY_DRAFT,
  type ComposerDraft,
  type ComposerRecord,
  type ComposerServices,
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
  BellIcon,
  BillingIcon,
  ConvertToProjectDialog,
  HelpIcon,
  DeleteIcon,
  KeyboardIcon,
  MeetingsIcon,
  MyWorkProjects,
  MyWorkSwitch,
  type MyWorkPart,
  OrganisationIcon,
  ProfileIcon,
  ProfileSettingsIcon,
  ShieldIcon,
  type SidebarDestination,
  StorageIcon,
  HomeHub,
  DesktopOnlyDialog,
  ImageAssetPicker,
  InvitationAcceptanceView,
  LibraryView,
  LoadingRows,
  LayoutContext,
  OpenHelpContext,
  PinContext,
  type LayoutStore,
  AddToBoardDialog,
  type BoardRecord,
  type DuplicateFlag,
  type MergeSide,
  type RecordReference,
  type ReminderActions,
  type ReminderDraft,
  ReminderEditor,
  ToastHost,
  forgetPlaces,
  showToast,
  type ProjectKeptItem,
  eachFile,
  formatDate,
  formatDateTime,
  localDateTime,
  type SchedulePeople,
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
  newProjectNameOf,
  type ProjectLocationValue,
  type StorageOverviewData,
  OrgSettingsBrandingPanel,
  OrgSettingsGeneralPanel,
  PictureIcon,
  OwnerExpiryReminderModal,
  ProfileNotificationPreferencesPanel,
  ProjectDashboardPayload,
  ProjectDashboardView,
  OrgStageConfigItem,
  LINK_COPIED,
  linkTo,
  setSharedAddress,
  RecordToolsProvider,
  FolderAccessDialog,
  FolderAccessProvider,
  type FolderAccessTools,
  type WindowsFolder,
  SummariseRecordDialog,
  type RecordRef,
  type RecordTools,
  type NoteAttachmentActions,
  OverviewNoteAttachmentItem,
  OverviewNoteCategoryItem,
  OverviewNoteItem,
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
  ProjectSettingsView,
  ProjectShell,
  ProjectTeamViewData,
  ProjectTeamWorkspace,
  ProjectsBrowserView,
  folderTrail,
  Avatar,
  Facts,
  libraryTrail,
  onlyLibraryFolder,
  leaveGuard,
  type PageNavProps,
  type ProjectFacts,
  QuickAccessPinItem,
  SaveSyncStatus,
  StructuredFormWrapper,
  TextField,
  WorkSpaceApprovedStage,
  WorkSpaceConflictPrompt,
  WorkSpaceConnectionSummary,
  WorkSpaceEntryItem,
  WorkSpaceFilterState,
  WorkSpaceView,
  AddFromWorkspaceDialog,
  AddToProjectsDialog,
  ConnectedStorageDialog,
  DEFAULT_FILE_VIEW,
  WORKSPACE_FILE_VIEW,
  folderPlaces,
  projectTabLabel,
  projectTabOf,
  type AddProblem,
  type PinRecord,
  type FilePlace,
  type TransferOptions,
  type SavedViewPreferences,
  ScheduleWorkspace,
  MeetingsWorkspace,
  VisualBoardStudio,
  VisualBoardsHome,
  type BoardDetailsPayload,
  type MeetingWorkspaceData,
  applyAppearanceTheme
} from '@cwos/ui';
import { ApiClientError, EstablishSessionApiResponse, apiFetch, webApiClient, type NoteAttachmentDefault } from './api/client';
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
import { PlatformAdministration } from './account/PlatformAdministration';
import { ShortcutKeySelect } from './account/ShortcutKeySelect';
import { BillingSettings } from './account/BillingSettings';
import { ExportDialog, type ExportTarget } from './account/ExportDialog';
import { CwosExportViewer } from './account/CwosExportViewer';
import type { CwosInspectResponse } from '@cwos/domain';
import { OrganisationManagement, OwnershipRequests, PendingDeletion } from './account/OrganisationManagement';
import type { DemoPeople } from '@cwos/ui';
import { METHOD_NAMES, ReauthenticationProvider, type PendingProof, type SignInMethod } from './account/Reauthentication';
import { useScheduleActions } from './schedule/useScheduleActions';
import { useSavedConversations } from './ask/useSavedConversations';
import { Alert, App as AntApp, Select } from 'antd';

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

/** The first words of a formatted text, without its formatting. */
function firstWords(html: string | undefined): string | null {
  if (!html) return null;
  const text = new DOMParser().parseFromString(html.replace(/<\/(p|li|h\d|div)>|<br\s*\/?>/gi, ' $&'), 'text/html').body.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  return text.length > 240 ? `${text.slice(0, 240).trimEnd()}…` : text || null;
}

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
  previousSectionId?: string | null;
  previousSubsectionId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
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
  showOrgNameOnHome?: boolean;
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
/** Opens a file with its own program, and says so when it was a copy for reading. */
const openOnComputer = async (bridge: Pick<CreativeWorkDesktopApi, 'openVerifiedSource'>, input: Parameters<CreativeWorkDesktopApi['openVerifiedSource']>[0]) => {
  if ((await bridge.openVerifiedSource(input)).readingCopy) showToast('You can look at this file but not change it, so a copy for reading opened. The file of the studio stays as it is.');
};

/** A place whose files are listed: a Project, or the person's own Workspace, whose id is their account. */
type FileScope = 'work_space' | 'personal_workspace' | 'project_documents' | 'project_library' | 'organisation_library';
/** A section whose files are on screen: a Project, the person's account or the Organisation, and which list of it. */
interface FilesOnScreen { id: string; scope: FileScope }
type DetailPatch = { description?: string | null; stage?: string | null; progress?: WorkSpaceEntryItem['progress']; referenceNumber?: string | null };
/** What the service says when the records it was given do not answer the question. */
const NOT_ANSWERED = 'I cannot verify that from the available information.';

interface FilesPlace { id: string; projectId: string | null; name: string; scope: 'work_space' | 'personal_workspace'; access: 'view' | 'edit' | 'full'; lifecycle: 'active' | 'archived' | 'trashed' }

/** The same page and file in the desktop app. It carries identifiers only, never a name or a path. */
const NO_LIBRARY: LibraryEntry[] = [];
const appLink = (route: WorkspaceRoute) => (entry: { inclusionId: string }) =>
  `creativeworkos://open${pathOfRoute({ ...route, folder: undefined, ...(route.view === 'project' || route.view === 'library' || route.view === 'workspace' ? { item: entry.inclusionId } : {}) } as WorkspaceRoute)}`;

/** The parts of an address after `?` that name a place in the app: the open folder. */
function pathOfSearch(url: URL): string {
  const route = routeOfPath(url.pathname + url.search);
  const at = route ? pathOfRoute(route).indexOf('?') : -1;
  return at < 0 ? '' : pathOfRoute(route!).slice(at);
}

/** The page a Pin opens: the record itself, or the list that holds it with the item marked. */
function routeOfPin(pin: QuickAccessPinItem): WorkspaceRoute {
  const { targetKind: kind, targetId: item, projectId, sectionScope } = pin;
  const inProject = (destination: ProjectDestination, at: { item?: string; folder?: string } = { item }): WorkspaceRoute => ({ view: 'project', origin: 'my_work', projectId: projectId!, destination, dashboardOpen: false, ...at });
  if (kind === 'project') return { view: 'project', origin: 'my_work', projectId: item, destination: 'work_space', dashboardOpen: false };
  if (kind === 'board') return { view: 'my_work', section: 'boards', item };
  if (kind === 'task') return projectId ? inProject('project_tasks') : { view: 'my_work', section: 'tasks', item };
  if (kind === 'meeting') return projectId ? inProject('project_meetings') : { view: 'my_work', section: 'meetings', item };
  if (kind === 'organisation_library_item' || sectionScope === 'organisation_library') return { view: 'library', item };
  const place = kind === 'work_space_folder' || pin.isFolder ? { folder: item } : { item };
  if (sectionScope === 'personal_workspace') return { view: 'workspace', ...place };
  if (!projectId) return { view: 'projects_browser' };
  if (kind === 'project_note') return inProject('notes');
  if (kind === 'project_document' || sectionScope === 'project_documents') return inProject('documents');
  if (kind === 'project_library_item' || sectionScope === 'project_library') return inProject('project_library');
  return inProject('work_space', place);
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
  const inviteToken = new URLSearchParams(url.hash.slice(1)).get('invite') ?? url.searchParams.get('invite');
  const verifyToken = url.searchParams.get('verify');
  const resetToken = url.searchParams.get('reset');
  const modeParam = url.searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const callbackCode = url.pathname === '/auth/callback' ? url.searchParams.get('code') : null;
  const callbackState = url.pathname === '/auth/callback' ? url.searchParams.get('state') : null;
  const callbackError = url.pathname === '/auth/callback' ? url.searchParams.get('error') : null;
  const rawNext = url.searchParams.get('next');
  const pathCandidate =
    rawNext ?? (url.pathname !== '/' && url.pathname !== '/auth/callback' ? url.pathname + pathOfSearch(url) : null);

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
  useEffect(() => {
    const followInvitation = () => {
      const token = new URLSearchParams(location.hash.slice(1)).get('invite');
      if (token && token !== pendingInviteToken) location.reload();
    };
    window.addEventListener('hashchange', followInvitation);
    return () => window.removeEventListener('hashchange', followInvitation);
  }, [pendingInviteToken]);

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
  const [showOrgNameOnHome, setShowOrgNameOnHome] = useState<boolean>(false);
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
  const [storageOverview, setStorageOverview] = useState<StorageOverviewData | null>(null);
  const [projectLocation, setProjectLocation] = useState<ProjectLocationValue>(DEFAULT_PROJECT_LOCATION);
  const [choosingFolder, setChoosingFolder] = useState(false);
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
  const [activePinId, setActivePinId] = useState<string | null>(null);

  /** The page alone, so opening a record on it does not load its lists again. */
  const routePage = pageOfRoute(route);

  /** The one AI & Search window. It lives above the pages, so going from one to another changes nothing in it. */
  const [ai, moveAi] = React.useReducer(aiSessionReducer, null, () => ({ mode: 'closed' as const, back: 'floating' as const, conversationId: crypto.randomUUID() }));
  const aiPlace = { onHome: route.view === 'home', narrow: mobile };
  /** It lies over the page, which waits underneath. */
  const aiOver = ai.mode === 'floating' || ai.mode === 'maximized';
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const activeThread = threads.find((thread) => thread.id === ai.conversationId) ?? null;
  /** Answers being written, by conversation. */
  const answering = React.useRef(new Map<string, AbortController>());
  /** The files of the latest question of a conversation, so it can be tried again. They are never saved. */
  const turnFiles = React.useRef(new Map<string, { turnId: string; files: ComposerFile[] }>());
  /** Unsent questions, by field or conversation. */
  const drafts = React.useRef(new Map<string, ComposerDraft>());
  const stopAnswers = () => { for (const controller of answering.current.values()) controller.abort(); answering.current.clear(); };
  /** Another account or Organisation begins with nothing of this one. */
  const forgetConversations = () => {
    stopAnswers();
    turnFiles.current.clear();
    drafts.current.clear();
    setThreads([]);
    moveAi({ type: 'forget', nextConversationId: crypto.randomUUID() });
  };
  const updateTurn = (threadId: string, turnId: string, patch: Partial<ConversationTurn>) => setThreads((prev) => prev.map((thread) => (thread.id === threadId
    ? { ...thread, turns: thread.turns.map((turn) => (turn.id === turnId ? { ...turn, ...patch } : turn)) } : thread)));

  // One status per list. `scope` is the Project a shared list was last loaded for, so switching
  // Projects shows loading instead of the previous Project's records.
  const [listStates, setListStates] = useState<Record<string, { scope: string; status: 'ready' | 'error' }>>({});
  const offlineNow = useRef(isOffline);
  offlineNow.current = isOffline;
  const markList = useCallback((key: string, status: 'ready' | 'error', scope = '') => {
    // A page this device never saw is not an error. It says that it needs a connection.
    if (status === 'error' && (offlineNow.current || !navigator.onLine)) return;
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
  const [showChatSettings, setShowChatSettings] = useState(false);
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
  const knownAuthority = React.useRef('');
  /** Goes up when this person's access may have changed, and makes the open lists read again. */
  const [accessVersion, setAccessVersion] = useState(0);
  const insideReader = useMemo(() => (desktopBridge && accountIdState ? createInsideReader(desktopBridge) : null), [accountIdState]);
  const findInside = async (query: string, projectId: string | undefined, signal: AbortSignal) => {
    const ofProject = (id: string): FilesHere[] => (['work_space', 'project_documents', 'project_library'] as const).map((scope) => ({ contextId: id, scope, projectId: id }));
    const places: FilesHere[] = projectId ? ofProject(projectId) : [
      { contextId: accountIdState!, scope: 'personal_workspace' }, ...(orgId ? [{ contextId: orgId, scope: 'organisation_library' as const }] : []), ...projects.filter((p) => (p.lifecycle ?? 'active') === 'active').flatMap((p) => ofProject(p.id))
    ];
    const { found, read, unread } = await insideReader!(query, places, signal);
    return {
      reading: false, read, unread,
      items: found.map(({ entry, place, snippet }): ConversationEvidenceItem => ({
        sourceType: 'file_content', sourceRecordId: entry.primaryInclusionId, projectId: place.projectId, sourceTitle: entry.displayName, path: entry.relativePath, physicalSourceIdentityId: entry.sourceIdentityId,
        section: place.scope === 'personal_workspace' || place.scope === 'note_attachment' ? undefined : place.scope, citableExcerptOrField: snippet
      }))
    };
  };
  /** Answers one question. Fixed requests and Help come first, then AI where a service is set up, else a plain search. */
  const saveConversationRef = React.useRef<(thread: ConversationThread) => Promise<void>>(async () => undefined);
  const answerTurn = async (thread: ConversationThread, turn: ConversationTurn, { files, explicit, before }: { files?: ComposerFile[]; /** The person pressed Ask AI. */ explicit?: boolean; /** What stood there, for a retry that brings nothing. */ before?: ConversationTurn } = {}) => {
    const { query, related, attached } = turn;
    const projectId = projectOfThread(thread);
    const settle = (patch: Partial<ConversationTurn>) => updateTurn(thread.id, turn.id, { status: 'ready', errorMessage: undefined, ...patch });
    if (isOffline) { settle(before ?? { status: 'offline' }); return; }
    if (explicit && orgLifecycle === 'restricted') { settle({ askRequested: true, status: 'restricted_ai' }); return; }

    const plain = !explicit && !related && !files?.length && !attached?.length;
    if (plain && detectDeferredAiCapability(query).deferred) {
      settle({ direct: true, askRequested: false, offerBrief: true, answer: 'This is not available yet. Creative Work OS does not keep a history it could summarise reliably. Brief Me shows where things stand now.' });
      return;
    }
    const help = plain ? findHelp(query, role) : null;
    if (help) { settle({ direct: true, askRequested: false, answer: `${help.title}\n${help.summary}`, helpTopic: help.id }); return; }
    const direct = plain ? readDirectRequest(query, localDateTime(Date.now()).slice(0, 10)) : null;
    if (direct?.kind === 'reminder' || direct?.kind === 'new_project') {
      if (orgLifecycle !== 'active') settle({ direct: true, askRequested: false, answer: 'Your Organisation is read-only, so nothing new can be created.' });
      else {
        settle({ direct: true, askRequested: false, answer: direct.kind === 'reminder' ? 'Check the reminder, then choose Save. Nothing is created until you do.' : 'Check the new Project, then choose Create. Nothing is created until you do.' });
        // The form belongs to the page, so a window that covers the page steps aside.
        if (liveRoute.current.view === 'home' || window.matchMedia('(max-width: 768px)').matches) moveAi({ type: 'minimize' });
        directRequestRef.current(direct, projectId ?? null);
      }
      return;
    }

    answering.current.get(thread.id)?.abort();
    const controller = new AbortController();
    answering.current.set(thread.id, controller);
    try {
      let patch: Partial<ConversationTurn>;
      if (related) {
        const { sections } = await webApiClient.findRelated(related, controller.signal);
        patch = {
          direct: true, sections, evidence: sections.flatMap((section) => section.items),
          answer: sections.length ? 'Linked items come first. The others only share words with the title.' : 'Nothing is linked to it, and no other item shares the words of its title.'
        };
      } else if (direct?.kind === 'overview') {
        const overview = await webApiClient.getWorkOverview(direct.overview, projectId, controller.signal);
        const span = `${formatDate(overview.from)} to ${formatDate(overview.to)}`;
        patch = {
          direct: true, askRequested: false, sections: overview.sections, evidence: overview.sections.flatMap((section) => section.items),
          answer: overview.sections.length
            ? `${projectId ? 'This Project' : 'Your work'}, ${span}. Taken from current Tasks, Events and Meetings${direct.overview === 'attention' ? ' by fixed rules' : ''}.`
            : `No ${direct.overview === 'attention' ? 'overdue, upcoming or unsent items' : 'Tasks, Events or Meetings'} match for ${span}. This covers Tasks, Events and Meetings only.`
        };
      } else {
        const refs = (attached ?? []).map((item) => ({ kind: item.sourceType!, id: item.sourceRecordId }));
        const result = files?.length
          ? await webApiClient.askWithFiles(query, projectId, files, refs, controller.signal, turn.id)
          : await (async () => {
            const goesOn = turn.askRequested && thread.turns.some((known) => known.id !== turn.id && known.answer);
            if (goesOn) await saveConversationRef.current(thread);
            return webApiClient.queryWorkspace(query, projectId, turn.askRequested, controller.signal, turn.id, refs, goesOn ? thread.id : undefined);
          })();
        patch = { answer: result.answer === NOT_ANSWERED ? 'I found nothing in your workspace that answers this. Try a name, or a word that stands in the record.' : result.answer, evidence: result.evidence, sections: undefined, notes: result.coverageLimitations };
      }
      const look = insideReader && !related && direct?.kind !== 'overview' && !files?.length;
      if (!controller.signal.aborted) {
        settle({ ...patch, redacted: undefined, askedAt: new Date().toISOString(), inside: look ? { reading: true, items: [], read: 0, unread: 0 } : undefined });
        // The results are there already. What stands inside files follows, read on this computer.
        if (look) void findInside(query, projectId, controller.signal).then(
          (inside) => updateTurn(thread.id, turn.id, { inside, notes: patch.notes?.filter((note) => !note.startsWith('Files were found by their name')) }),
          () => updateTurn(thread.id, turn.id, { inside: undefined }));
      }
      else settle(before ?? { status: 'cancelled' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Workspace search is unavailable.';
      if (controller.signal.aborted) settle(before ?? { status: 'cancelled' });
      else if (err instanceof ApiClientError && err.code === 'RESTRICTED_READ_ONLY') settle({ askRequested: true, status: 'restricted_ai' });
      else if (before) { settle(before); showToast(`${message} The earlier answer is still here.`); }
      else settle({ status: 'error', errorMessage: message });
    } finally {
      if (answering.current.get(thread.id) === controller) answering.current.delete(thread.id);
    }
  };

  /**
   * Sends a question. From the window it goes on with the conversation that is open there. From a page it begins a new one,
   * `search` only looks things up, and never asks the AI service.
   */
  const submitQuery = (q: string, draft: ComposerDraft = EMPTY_DRAFT, { related, inWindow, search }: { related?: { kind: string; id: string }; inWindow?: boolean; search?: boolean } = {}) => {
    const now = Date.now();
    const id = inWindow || ai.mode === 'closed' ? ai.conversationId : crypto.randomUUID();
    const known = inWindow ? activeThread : null;
    const turn: ConversationTurn = {
      id: crypto.randomUUID(), query: q, askedAt: new Date(now).toISOString(), startedAt: now, status: 'loading', evidence: [], related,
      askRequested: !related && !search && (aiReady || draft.files.length + draft.records.length > 0),
      fileNames: draft.files.length ? draft.files.map((f) => f.file.name) : undefined,
      attached: draft.records.length ? draft.records.map((r) => ({ sourceType: r.kind, sourceRecordId: r.id, sourceTitle: r.name, projectId: r.projectId })) : undefined
    };
    const thread: ConversationThread = known ? { ...known, updatedAt: turn.askedAt!, turns: [...known.turns, turn] }
      : { id, title: q.length > 60 ? `${q.slice(0, 60)}…` : q, scopeKey: route.view === 'project' ? `project:${route.projectId}` : 'workspace', pinned: false, updatedAt: turn.askedAt!, turns: [turn] };
    setThreads((prev) => [thread, ...prev.filter((other) => other.id !== id)]);
    if (draft.files.length) turnFiles.current.set(id, { turnId: turn.id, files: draft.files }); else turnFiles.current.delete(id);
    moveAi({ type: 'open', conversationId: id, ...aiPlace });
    void answerTurn(thread, turn, { files: draft.files });
  };
  const retryTurn = (thread: ConversationThread, turn: ConversationTurn, explicit = false) => {
    const kept = turnFiles.current.get(thread.id);
    const files = kept?.turnId === turn.id ? kept.files : undefined;
    if (turn.fileNames?.length && !files) { showToast('The files of this question are not kept. Attach them again and ask once more.'); return; }
    const next: ConversationTurn = { ...turn, status: 'loading', startedAt: Date.now(), errorMessage: undefined, askRequested: explicit || (!turn.related && !turn.direct && aiReady) || turn.askRequested };
    updateTurn(thread.id, turn.id, next);
    void answerTurn(thread, next, { files, explicit, before: ['ready', 'saved', 'restricted_ai'].includes(turn.status) ? turn : undefined });
  };
  const deleteConversation = (id: string) => {
    answering.current.get(id)?.abort();
    turnFiles.current.delete(id);
    drafts.current.delete(id);
    void conversations.remove(id);
    setThreads((prev) => prev.filter((thread) => thread.id !== id));
    if (id === ai.conversationId) moveAi({ type: 'show', conversationId: crypto.randomUUID() });
  };
  const historyScope = React.useRef(crypto.randomUUID());
  /** How many pages of this app are before the open one. It survives a reload, because the browser keeps it with the page. */
  const historyAt = () => Number((window.history.state as { at?: number } | null)?.at ?? 0);
  /** Browsers without this keep the button on, and it then does nothing at the last page. */
  const canGoForward = () => (window as { navigation?: { canGoForward: boolean } }).navigation?.canGoForward ?? true;
  const shownAt = React.useRef(historyAt());
  const passGuard = React.useRef(false);
  /** The next change of page takes the place of this one. */
  const replaceNext = React.useRef(false);
  const liveRoute = React.useRef(route);
  liveRoute.current = route;
  /** Where Settings and Help lead back to. */
  const beforeSettings = React.useRef<WorkspaceRoute>({ view: 'home' });
  if (!isSettingsRoute(route)) beforeSettings.current = route;
  /** Where each page was scrolled to during this visit, so coming back finds the same row (UX-117). */
  const scrollByPath = React.useRef(new Map<string, number>());
  const restoreScroll = React.useRef<string | null>(null);
  const showRoute = (next: WorkspaceRoute) => {
    scrollByPath.current.set(pathOfRoute(liveRoute.current), window.scrollY);
    restoreScroll.current = pathOfRoute(next);
    if (pageOfRoute(next) !== pageOfRoute(liveRoute.current)) setTaskDrillDown(null);
    // The window makes room for the page that was asked for.
    if (pathOfRoute(next) !== pathOfRoute(liveRoute.current)) moveAi({ type: 'page_changed', onHome: next.view === 'home', narrow: window.matchMedia('(max-width: 768px)').matches });
    setDrawerOpen(false); setNotificationsOpen(false); setAccountNotice(null);
    liveRoute.current = next;
    updateRoute(next);
  };
  const setRoute = (next: WorkspaceRoute, how: 'push' | 'replace' = 'push') => {
    // A click or key outside a form with unsaved text asks first. Saving, and buttons inside the form, never ask.
    const by = window.event;
    if (leaveGuard.ask && (by instanceof MouseEvent || by instanceof KeyboardEvent) && by.target instanceof Element && !by.target.closest('[data-unsaved]')
      && pathOfRoute(next) !== pathOfRoute(liveRoute.current)) {
      leaveGuard.ask(() => setRoute(next, how));
      return;
    }
    const path = pathOfRoute(next);
    const at = historyAt();
    if (replaceNext.current) how = 'replace';
    replaceNext.current = false;
    if (stage !== 'workspace' || how === 'replace') history.replaceState({ workspace: historyScope.current, route: next, at }, '', path);
    else if (path !== pathOfRoute(liveRoute.current)) history.pushState({ workspace: historyScope.current, route: next, at: at + 1 }, '', path);
    shownAt.current = historyAt();
    showRoute(next);
  };
  const openHelpTopic = (topic: string) => setRoute({ view: 'help', topic });
  /** Opens or closes the record that belongs to the page. The address and the Back button follow. */
  const openItem = (item: string | null) => {
    const current = liveRoute.current;
    if (!('item' in current ? current.item ?? null : null) && !item) return;
    setRoute({ ...current, item: item ?? undefined } as WorkspaceRoute);
  };
  useEffect(() => {
    if (stage !== 'workspace') return;
    window.history.scrollRestoration = 'manual';
    const back = (e: PopStateEvent) => {
      const by = historyAt() - shownAt.current;
      if (leaveGuard.ask && by && !passGuard.current) {
        // Something typed is not saved. Stay on the page, ask, and only then go.
        passGuard.current = true;
        window.history.go(-by);
        leaveGuard.ask(() => window.history.go(by));
        return;
      }
      if (passGuard.current && !by) { passGuard.current = false; return; }
      passGuard.current = false;
      shownAt.current = historyAt();
      const known = e.state?.workspace === historyScope.current ? (e.state.route as WorkspaceRoute) : null;
      showRoute(known ?? routeOfPath(window.location.pathname + window.location.search) ?? { view: 'home' });
    };
    // Closing or reloading a browser tab. The browser words its own question. The desktop window would just stay open, so not there.
    const close = (e: BeforeUnloadEvent) => { if (leaveGuard.ask && !desktopBridge) e.preventDefault(); };
    window.addEventListener('popstate', back);
    window.addEventListener('beforeunload', close);
    return () => { window.removeEventListener('popstate', back); window.removeEventListener('beforeunload', close); };
  }, [stage]);
  useEffect(() => {
    const path = restoreScroll.current;
    if (!path) return;
    restoreScroll.current = null;
    const target = scrollByPath.current.get(path) ?? 0;
    window.scrollTo(0, target);
    if (!target) return;
    // The list may still be loading. Try until it is long enough, or until the person scrolls.
    const until = Date.now() + 3000;
    const timer = window.setInterval(() => {
      window.scrollTo(0, target);
      if (Math.abs(window.scrollY - target) < 2 || Date.now() > until) stop();
    }, 60);
    const stop = () => { window.clearInterval(timer); window.removeEventListener('wheel', stop); window.removeEventListener('keydown', stop); window.removeEventListener('pointerdown', stop); };
    window.addEventListener('wheel', stop, { passive: true }); window.addEventListener('keydown', stop); window.addEventListener('pointerdown', stop);
    return stop;
  }, [route]);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectSectionId, setNewProjectSectionId] = useState('');
  const [newProjectSubsectionId, setNewProjectSubsectionId] = useState('');
  const [newProjectDraftId, setNewProjectDraftId] = useState<string>(() => crypto.randomUUID());
  const [newProjectSubmitting, setNewProjectSubmitting] = useState(false);
  const [newProjectError, setNewProjectError] = useState<string | null>(null);
  const [projectList, setProjects] = useState<LocalProject[]>([]);
  // The device keeps Projects by identifier and the server by date, so the order is set here, once, for every list.
  const projects = useMemo(() => [...projectList].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })), [projectList]);
  const browserProjects = useMemo(() => projects.map((project) => ({ ...project, description: firstWords(project.aboutContent) })), [projects]);
  const [sections, setSections] = useState<HierarchySectionItem[]>([]);
  const [subsections, setSubsections] = useState<HierarchySubsectionItem[]>([]);
  const [projectsLifecycleFilter, setProjectsLifecycleFilter] =
    useState<ProjectLifecycleState>('active');
  const [projectTeamData, setProjectTeamData] = useState<ProjectTeamViewData | null>(null);
  const [projectTeamLoading, setProjectTeamLoading] = useState(false);
  const [projectTeamError, setProjectTeamError] = useState<string | null>(null);
  const [projectActionError, setProjectActionError] = useState<string | null>(null);
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null);
  const { message } = AntApp.useApp();

  const [workSpaceEntries, setWorkSpaceEntries] = useState<WorkSpaceEntryItem[]>([]);
  const [workSpaceConnections, setWorkSpaceConnections] = useState<WorkSpaceConnectionSummary[]>([]);
  /** The Project's folder on another computer, when this one has none for it. */
  const [folderElsewhere, setFolderElsewhere] = useState<{ name: string; connectionId: string } | null>(null);
  /** The last list of each Project during this visit, for the time without a connection. Never written to the device. */
  const [notLoadedOffline, setNotLoadedOffline] = useState(false);
  const [projectFacts, setProjectFacts] = useState<ReadonlyMap<string, ProjectFacts>>();
  const [converting, setConverting] = useState<WorkSpaceEntryItem[] | null>(null);
  const [addingToProjects, setAddingToProjects] = useState<WorkSpaceEntryItem[] | null>(null);
  const [addingFromWorkspace, setAddingFromWorkspace] = useState<{ projectId: string; name: string } | null>(null);
  const [addingFromStorage, setAddingFromStorage] = useState<FilesPlace | null>(null);
  /** The Projects opened last on this device by this account, newest first. */
  const [recentProjectIds, setRecentProjectIds] = useState<string[]>([]);
  const [copyingFromLibrary, setCopyingFromLibrary] = useState<{ entries: LibraryEntry[]; destination: 'project_library' | 'work_space'; from: { id: string; scope: 'organisation_library' | 'project_library' } } | null>(null);
  const [folderToMap, setFolderToMap] = useState<{ place: FilesOnScreen; connectionId: string; selectionToken: string; path: string } | null>(null);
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
    useState<SavedViewPreferences>(DEFAULT_FILE_VIEW);
  const [temporaryDashboardFilter, setTemporaryDashboardFilter] =
    useState<WorkSpaceFilterState | null>(null);
  const [userPins, setUserPins] = useState<QuickAccessPinItem[]>([]);

  const refreshQuickAccessPins = useCallback(async () => {
    try {
      // Without a connection this is what the device saw last, so pins do not vanish from the sidebar.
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
  }, []);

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
        | 'task'
        | 'project_note'
        | 'board'
        | 'meeting'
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
            labelSnapshot: params.label.slice(0, 300) || 'Untitled',
            // The desktop app also lists files the server has no registration of.
            ...(desktopBridge ? { onDevice: true } : {})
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
    [desktopBridge, isOffline, orgLifecycle, userPins, refreshQuickAccessPins]
  );

  const pinStore = useMemo(() => (orgLifecycle !== 'active' || isOffline ? null : {
    isPinned: (id: string) => pinnedSourceEntryIds.has(id),
    toggle: ({ kind, id, projectId, label }: PinRecord) => {
      const pinned = pinnedSourceEntryIds.has(id);
      void handleToggleQuickAccessPin({ targetKind: kind, targetId: id, projectId, label, currentlyPinned: pinned }).then(
        () => showToast(pinned ? `${label} is no longer pinned` : `${label} is pinned`), () => showToast('The Pin could not be changed. Try again.'));
    }
  }), [orgLifecycle, isOffline, pinnedSourceEntryIds, handleToggleQuickAccessPin]);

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

  const copyLinkRef = useRef((path: string) => { void path; });
  const handleCopyQuickAccessLink = useCallback((pin: QuickAccessPinItem) => {
    copyLinkRef.current(pathOfRoute(routeOfPin(pin)));
  }, []);

  const handleOpenQuickAccessItem = useCallback(
    async (pin: QuickAccessPinItem) => {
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

      if (['task', 'meeting', 'board', 'project_note'].includes(pin.targetKind)) {
        setActivePinId(pin.id);
        setRoute(routeOfPin(pin));
        return;
      }

      const scope: 'work_space' | 'project_documents' | 'project_library' | 'organisation_library' | 'personal_workspace' =
        pin.sectionScope === 'personal_workspace' ? 'personal_workspace' : pin.sectionScope === 'project_documents' || pin.targetKind === 'project_document'
          ? 'project_documents'
          : pin.sectionScope === 'project_library' || pin.targetKind === 'project_library_item'
            ? 'project_library'
            : pin.sectionScope === 'organisation_library' || pin.targetKind === 'organisation_library_item'
              ? 'organisation_library'
              : 'work_space';

      const isFolder = pin.targetKind === 'work_space_folder' || Boolean(pin.isFolder);

      // 2. File on Desktop -> execute established native file-opening pathway
      if (!isFolder && desktopBridge) {
        const ctxId = scope === 'organisation_library' ? orgId : scope === 'personal_workspace' ? accountIdState : pin.projectId;
        if (ctxId) {
          try {
            const listed = await listAllSourceEntries(desktopBridge, {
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
              await openOnComputer(desktopBridge, { sourceIdentityId: match.sourceIdentityId, contextId: ctxId });
              return;
            }
          } catch (err) {
            setWorkSpaceActionError(
              err instanceof Error ? err.message : 'Unable to open pinned file'
            );
          }
        }
      }

      // 3. A folder, or any file in a browser: its own list, with the item marked
      setActivePinId(pin.id);
      setRoute(routeOfPin(pin));
    },
    [desktopBridge, orgId, accountIdState]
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
            showOrgNameOnHome: Boolean(g.showOrgNameOnHome),
            website: g.website ?? '',
            contactEmail: g.contactEmail ?? '',
            phoneNumber: g.phoneNumber ?? '',
            address: g.address ?? ''
          });
          setOrgLogoUrl(g.logoUrl ?? null);
          setShowOrgNameOnHome(Boolean(g.showOrgNameOnHome));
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
  }, [stage, routePage, refreshOrgSettingsData]);

  /** Folders on this computer come from the desktop app, so this also works without internet. */
  const refreshStorageOverview = useCallback(async () => {
    if (!desktopBridge) return;
    setStorageOverview(await desktopBridge.getStorageOverview().catch(() => null));
  }, [desktopBridge]);

  const connectionsOpen = route.view === 'org_settings' && route.tab === 'connections';
  useEffect(() => {
    if (stage === 'workspace') void refreshStorageOverview();
  }, [stage, connectionsOpen, newProjectOpen, refreshStorageOverview]);

  useEffect(() => {
    // Until UX-101 the browser kept its own storage list. It was never verified by this computer.
    try { localStorage.removeItem('cwos-storage-connections'); } catch { /* nothing to clean up */ }
  }, []);

  const copyProjectLink = (projectId: string) => {
    copyLinkRef.current(`/projects/${projectId}`);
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
      !newProjectOpen && !aiOver && !notificationsOpen,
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
  useWorkspaceShortcut('goMyWork', canNavigateByShortcut, () => navigateByShortcut({ view: 'workspace' }));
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
  useProvideHeaderSearch(route.view === 'profile' && route.tab === 'shortcuts' ? { label: 'Search shortcuts', testId: 'shortcuts-search', value: shortcutQuery, onChange: setShortcutQuery } : null);
  useEffect(() => {
    if (!focusShortcutList || route.view !== 'profile' || route.tab !== 'shortcuts') return;
    setFocusShortcutList(false);
    focusHeaderSearch();
  });
  const goBack = useRef<() => void>(() => undefined);
  const goUp = useRef<(() => void) | undefined>(undefined);
  const sidebarKey = useRef(toggleSidebar);
  sidebarKey.current = toggleSidebar;
  useEffect(() => desktopBridge?.onOpenPage?.((page) => {
    const next = routeOfPath(page);
    if (next && liveRoute.current) setRoute(next);
  }), []);
  const openShortcutList = useCallback(() => {
    setNotificationsOpen(false);
    setRoute({ view: 'profile', tab: 'shortcuts' });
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
      // Ctrl/Cmd+K: AI & Search. While someone types it does nothing, and it keeps the browser from taking the key for its address bar.
      if ((mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k' && !overlayOpen) {
        if (typing || invokeWorkspaceShortcut('focusSearch')) event.preventDefault();
        return;
      }
      if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey && !typing && !overlayOpen) {
        event.preventDefault();
        openShortcutList();
        return;
      }
      if ((mac ? event.metaKey : event.ctrlKey) && !event.altKey && !event.shiftKey && event.code === 'Backslash') {
        event.preventDefault();
        sidebarKey.current();
        return;
      }
      // Back and Forward. Browsers already do this on the web, so only the desktop app handles it here.
      if (desktopBridge && !typing) {
        const back = mac ? event.metaKey && event.key === '[' : event.altKey && !event.ctrlKey && event.key === 'ArrowLeft';
        const forward = mac ? event.metaKey && event.key === ']' : event.altKey && !event.ctrlKey && event.key === 'ArrowRight';
        if (back || forward) {
          event.preventDefault();
          if (back) goBack.current(); else window.history.forward();
        }
      }
      if (!typing && !overlayOpen && event.key === 'ArrowUp' && !event.shiftKey && goUp.current && (mac ? event.metaKey && !event.altKey : event.altKey && !event.ctrlKey)) {
        event.preventDefault();
        goUp.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, desktopBridge, openShortcutList]);
  useWorkspaceShortcut('focusSearch', stage === 'workspace', () => {
    const find = () => document.querySelector<HTMLElement>('.cw-ai-window .cw-composer textarea, [data-testid="ask-search-composer-home"] textarea');
    if (find()) return find()!.focus();
    moveAi(ai.mode === 'minimized' ? { type: 'resume', ...aiPlace } : { type: 'open', ...aiPlace });
  });

  const [pendingCapture, setPendingCapture] = useState<{ command: WorkspaceShortcut; destination: WorkspaceRoute } | null>(null);
  const canStartCapture = canNavigateByShortcut && !aiOver && orgLifecycle !== 'restricted';
  const startCapture = (command: WorkspaceShortcut, destination: WorkspaceRoute) => {
    setPendingCapture({ command, destination });
    navigateByShortcut(destination);
  };
  const captureProjectRoute = route.view === 'project' ? route : null;
  const captureProject = captureProjectRoute && projects.find((project) => project.id === captureProjectRoute.projectId);
  const canCaptureInProject = stage === 'workspace' && orgLifecycle === 'active' &&
    !aiOver && !notificationsOpen && !newProjectOpen && Boolean(captureProject &&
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
    if (captureProjectRoute) startCapture('createNote', { ...captureProjectRoute, dashboardOpen: false, destination: 'notes', item: undefined });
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
  // Said once, the first time this browser works offline (UX-146). The full text stays in Settings, General.
  useEffect(() => {
    if (!isOffline || desktopBridge || !persistenceDiag || stage !== 'workspace') return;
    try {
      if (localStorage.getItem('cwos_offline_told')) return;
      localStorage.setItem('cwos_offline_told', '1');
    } catch { return; }
    showToast('You are offline. Your work is kept in this browser and sent when you reconnect. Do not clear its data before then.');
  }, [isOffline, persistenceDiag, stage]);
  const [quarantineError, setQuarantineError] = useState<string | null>(null);

  // Phase 08 Overview, About & Project Notes state
  const [noteEditorsByProj, setNoteEditorsByProj] = useState<Record<string, Awaited<ReturnType<typeof webApiClient.getProjectOverview>>['noteEditors']>>({});
  const [overviewCategoriesByProj, setOverviewCategoriesByProj] = useState<
    Record<string, OverviewNoteCategoryItem[]>
  >({});
  const [overviewTrashedNotesByProj, setOverviewTrashedNotesByProj] = useState<
    Record<string, OverviewNoteItem[]>
  >({});
  const [overviewAttachmentsByNote, setOverviewAttachmentsByNote] = useState<
    Record<string, OverviewNoteAttachmentItem[]>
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
  const openContact = route.view === 'contacts' && route.item ? `${route.list ?? 'people'}:${route.item}` : null;
  useEffect(() => {
    setSelectedPersonDetails(null);
    setSelectedCompanyDetails(null);
    if (!openContact || stage !== 'workspace') return;
    const [list, id] = openContact.split(':') as [string, string];
    let current = true;
    const failed = () => { if (current) { showToast('This Contact is unavailable or was merged.'); openItem(null); } };
    if (list === 'companies') webApiClient.getCompanyContactDetails(id).then((details) => { if (current) setSelectedCompanyDetails(details); }, failed);
    else webApiClient.getPersonContactDetails(id).then((details) => { if (current) setSelectedPersonDetails(details); }, failed);
    return () => { current = false; };
  }, [openContact, stage]);
  const [projectContactsByProj, setProjectContactsByProj] = useState<
    Record<string, { people: ProjectContactItem[]; companies: ProjectContactItem[]; roleSuggestions: string[] }>
  >({});
  const [taskDrillDown, setTaskDrillDown] = useState<{ metric?: string; assigneeId?: string } | null>(null);
  const [boardRecord, setBoardRecord] = useState<BoardRecord | null>(null);
  const addScheduleItemToBoard = (item: ScheduleItemSummary) => setBoardRecord({ targetKind: item.itemKind === 'meeting' ? 'meeting' : 'schedule_event', targetId: item.id, label: item.title, projectId: item.projectId });
  const taskStore = useMemo(() => createTaskLocalStore(desktopBridge), [desktopBridge]);
  const [overviewAttachDefaultByProj, setOverviewAttachDefaultByProj] = useState<
    Record<string, NoteAttachmentDefault | null>
  >({});
  // Phase 13 Schedule & Calendar state
  const [scheduleItems, setScheduleItems] = useState<ScheduleItemSummary[]>([]);
  const [schedulePrefs, setSchedulePrefs] = useState<ScheduleViewPreferences>(
    DEFAULT_SCHEDULE_VIEW_PREFERENCES
  );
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
  const [activeMeetingWorkspace, setActiveMeetingWorkspace] =
    useState<MeetingWorkspaceData | null>(null);
  // Phase 16 Personal Boards state
  const [_personalBoards, setPersonalBoards] = useState<BoardSummaryItem[]>([]);
  const [_activeBoardDetails, setActiveBoardDetails] = useState<BoardDetailsPayload | null>(null);
  const [keptByProj, setKeptByProj] = useState<Record<string, ProjectKeptItem[]>>({});
  const refreshKept = useCallback(async (projectId: string) => {
    const { items } = await webApiClient.listKeptItems(projectId);
    setKeptByProj((prev) => ({ ...prev, [projectId]: items }));
  }, []);
  const toggleKept = async (projectId: string, item: ProjectKeptItem, keep: boolean) => {
    try {
      const { items } = await (keep ? webApiClient.keepItem(projectId, item) : webApiClient.releaseItem(projectId, item));
      setKeptByProj((prev) => ({ ...prev, [projectId]: items }));
      showToast(keep ? 'Kept at top for everyone in this Project' : 'Removed from top', () => toggleKept(projectId, item, !keep));
    } catch (err) {
      showToast(isOffline ? 'Connect to change what is kept at top.' : err instanceof Error ? err.message : 'It could not be changed. Try again.');
    }
  };
  const [projectDashboardData, setProjectDashboardData] = useState<ProjectDashboardPayload | null>(null);
  const [projectDashboardError, setProjectDashboardError] = useState<string | null>(null);
  const [orgBillingStatus, setOrgBillingStatus] = useState<BillingStatusViewModel | null>(null);
  const [exportTarget, setExportTarget] = useState<ExportTarget | null>(null);
  const [cwosViewer, setCwosViewer] = useState<{
    open: boolean;
    snapshot: CwosInspectResponse | null;
    fileName: string | null;
    loading: boolean;
    error: string | null;
  }>({ open: false, snapshot: null, fileName: null, loading: false, error: null });

  const inspectCwosBase64 = useCallback(async (packageBase64: string, fileName: string) => {
    setCwosViewer({ open: true, snapshot: null, fileName, loading: true, error: null });
    try {
      const snapshot = await webApiClient.inspectCwosPackage(packageBase64);
      setCwosViewer({ open: true, snapshot, fileName, loading: false, error: null });
    } catch (err) {
      setCwosViewer({
        open: true,
        snapshot: null,
        fileName,
        loading: false,
        error: err instanceof Error ? err.message : 'This .cwos package could not be opened.'
      });
    }
  }, []);

  const inspectCwosFile = useCallback(async (file: File) => {
    if (!/\.cwos$/i.test(file.name)) {
      setCwosViewer({
        open: true,
        snapshot: null,
        fileName: file.name,
        loading: false,
        error: 'Please select a valid Creative Work OS (.cwos) export package.'
      });
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    await inspectCwosBase64(btoa(binary), file.name);
  }, [inspectCwosBase64]);

  useEffect(() => {
    if (stage !== 'workspace' || !desktopBridge?.consumePendingCwosPackage) return;
    const checkPending = () => {
      void desktopBridge.consumePendingCwosPackage?.()
        .then((pkg) => {
          if (pkg) void inspectCwosBase64(pkg.packageBase64, pkg.fileName);
        })
        .catch((err) => {
          setCwosViewer({
            open: true,
            snapshot: null,
            fileName: null,
            loading: false,
            error: err instanceof Error ? err.message : 'Could not read the selected .cwos file.'
          });
        });
    };
    checkPending();
    return desktopBridge.onCwosPackageOpened?.(checkPending);
  }, [desktopBridge, inspectCwosBase64, stage]);

  const openOriginalProjectLocation = useCallback(async (projectId: string, projectName: string) => {
    if (desktopBridge?.openProjectLocation) {
      try {
        const res = await desktopBridge.openProjectLocation({ projectId });
        if (res.opened) {
          showToast(`Opened original location for “${projectName}”`);
        } else {
          showToast(res.reason ?? `Original storage folder for “${projectName}” is unavailable on this computer.`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : `Could not open original location for “${projectName}”.`);
      }
      return;
    }
    // Web fallback (§10.2): offer authorised Copy Path if known, or Open in Desktop App link
    try {
      const res = await webApiClient.getProjectWorkSpace(projectId, false);
      const rootConn = res.connections.find((c) => c.isFolderRoot && c.state !== 'disconnected') ?? res.connections[0];
      if (!rootConn) {
        showToast(`No storage folder is connected for “${projectName}” yet.`);
        return;
      }
      const desktopUrl = `creativeworkos://open/projects/${projectId}/work-space`;
      showToast(
        `Original folders open in the desktop app (“${rootConn.displayName}”).`,
        undefined,
        {
          label: 'Open in Desktop App',
          run: () => { window.location.href = desktopUrl; }
        }
      );
    } catch {
      showToast('Original folders open in the Creative Work OS desktop app.');
    }
  }, [desktopBridge]);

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
  }, [stage, routePage]);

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
  const conversations = useSavedConversations({ ready: conversationsReady, isOffline, threads, setThreads });
  saveConversationRef.current = conversations.saveNow;

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(SERVER_AWAY, onOffline);
    return () => {
      window.removeEventListener(SERVER_AWAY, onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  // The network can be there while the server is not. It is asked now and then until it answers.
  useEffect(() => {
    if (!isOffline) return;
    const ask = async () => {
      if (navigator.onLine && (await fetch('/v1/auth/entry-config').catch(() => null))?.ok) setIsOffline(false);
    };
    const timer = window.setInterval(() => void ask(), 10_000);
    return () => clearInterval(timer);
  }, [isOffline]);

  useEffect(() => {
    // The desktop app keeps its own copy, so nothing about a browser is true there.
    if (!desktopBridge) void probeBrowserPersistenceDiagnostics().then(setPersistenceDiag);
  }, [desktopBridge]);

  /** What this computer keeps, in the desktop app: Sections, Projects, and the Notes of everybody in them. */
  const readDesktopStore = useCallback(async () => {
    if (!desktopBridge) return;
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
        setSavedDrafts(recs.filter((r) => r.recordKind === 'project_note').map((r) => ({
          key: r.recordId, accountId: '', orgId: '', id: r.recordId, projectId: r.projectId, recordKind: 'project_note', title: r.title, content: r.content, categoryId: r.categoryId ?? null,
          lifecycle: r.lifecycle ?? 'active', rowRevision: r.rowRevision, syncState: r.syncState, updatedAt: r.updatedAt
        })));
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
        // The text of About comes with the Overview, so what is on screen stays.
        if (localProjects.length > 0 || isOffline) setProjects((prev) => localProjects.map((p) => {
          const shown = prev.find((one) => one.id === p.id);
          return shown ? { ...p, aboutContent: shown.aboutContent, aboutRevision: shown.aboutRevision } : p;
        }));
      })
      .catch(() => undefined);
  }, [isOffline]);

  const hydrateFromBrowserStore = useCallback(async () => {
    if (desktopBridge) return readDesktopStore();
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

  const syncOnce = useCallback(async () => {
    if (desktopBridge) {
      if (!isOffline) {
        await desktopBridge.syncNow().catch(() => undefined);
      }
      await readDesktopStore();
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
  }, [desktopBridge, hydrateFromBrowserStore, isOffline, readDesktopStore]);

  // One at a time. A second one beside it would ask the server what it has before the first one has sent what is new here,
  // and that answer would then take the new work off the page. Whoever asks meanwhile waits for one more round.
  const latestSync = useRef(syncOnce);
  latestSync.current = syncOnce;
  const syncing = useRef<{ running: Promise<void> | null; next: Promise<void> | null }>({ running: null, next: null });
  const syncWorkspaceState = useCallback((): Promise<void> => {
    const state = syncing.current;
    const begin = () => { state.running = latestSync.current().finally(() => { state.running = null; }); return state.running; };
    if (!state.running) return begin();
    return (state.next ??= state.running.catch(() => undefined).then(() => { state.next = null; return begin(); }));
  }, [syncOnce]);

  const archiveProjectWithUndo = async (projectId: string) => {
    const name = projects.find((p) => p.id === projectId)?.name ?? 'Project';
    try {
      await webApiClient.archiveProject(projectId);
      showToast(`${name} archived`, () => webApiClient.restoreProject(projectId).then(() => syncWorkspaceState()).catch((err: unknown) => {
        void message.error(`${name} is still archived. ${err instanceof Error ? err.message : 'Try again from Projects, Archived.'}`);
      }));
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
        // Choices of an earlier version may name columns and sort orders that are gone.
        const old = JSON.parse(saved) as Partial<SavedViewPreferences>;
        setWorkSpacePreferences({
          ...DEFAULT_FILE_VIEW, ...old, sortBy: ['name', 'stage', 'progress'].includes(old.sortBy ?? '') ? old.sortBy! : 'name',
          hiddenColumns: (old.hiddenColumns ?? []).filter((column) => ['description', 'stage', 'progress'].includes(column))
        });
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
    (next: SavedViewPreferences) => {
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

  /** The files of a Project, or of the person's own Workspace when the context is their account. */
  /** The id a file has on this computer, by the id everyone uses. Filled each time a list is read. */
  const localFileIds = useRef(new Map<string, string>());
  /**
   * The files of one section. The desktop app lists what is really on this computer, also without a connection, together
   * with the details everyone shares and what colleagues added elsewhere. A browser shows what the server knows.
   */
  const readSection = useCallback(async (scope: FileScope, contextId: string, includeHidden: boolean) => {
    const fromServer = (hiddenToo: boolean): Promise<ServerSection & { approvedStages?: WorkSpaceApprovedStage[] }> =>
      scope === 'personal_workspace' ? webApiClient.getWorkspaceFiles(hiddenToo) : scope === 'work_space' ? webApiClient.getProjectWorkSpace(contextId, hiddenToo)
        : scope === 'project_documents' ? webApiClient.getProjectDocuments(contextId, hiddenToo) : scope === 'project_library' ? webApiClient.getProjectLibrary(contextId, hiddenToo) : webApiClient.getOrganisationLibrary(hiddenToo);
    if (!desktopBridge) {
      const server = await fromServer(includeHidden);
      return { files: server.entries.map(fromServerFile), connections: server.connections as SectionConnection[], toSend: [], stages: server.approvedStages };
    }
    const [{ entries }, { connections }, server] = await Promise.all([
      listAllSourceEntries(desktopBridge, { contextId, sectionScope: scope, includeHidden: true }),
      desktopBridge.listSourceConnections({ contextId, sectionScope: scope }),
      fromServer(true).catch(() => null)
    ]);
    const merged = mergeSectionFiles({ entries, connections, server, includeHidden, pinnedIds: pinnedSourceEntryIds });
    for (const file of merged.files) if (file.localId) localFileIds.current.set(file.inclusionId, file.localId); else localFileIds.current.delete(file.inclusionId);
    return { ...merged, stages: server?.approvedStages };
  }, [desktopBridge, isOffline, pinnedSourceEntryIds]);

  const readFiles = useCallback(async (contextId: string, includeHidden: boolean) => {
    const read = await readSection(contextId === accountIdState ? 'personal_workspace' : 'work_space', contextId, includeHidden);
    const draftMap = new Map(desktopBridge ? [] : savedDrafts.filter((d) => d.recordKind === 'section_file_context' && d.projectId === contextId).map((d) => [d.id, d]));
    const entries = read.files.map((file): WorkSpaceEntryItem => {
      const draft = draftMap.get(file.inclusionId);
      return {
        ...file, syncState: draft?.syncState ?? (file.localId ? undefined : 'server_accepted'),
        ...(draft ? {
          description: draft.content, stage: draft.stage !== undefined ? draft.stage : file.stage, progress: draft.progress !== undefined ? draft.progress : file.progress,
          referenceNumber: draft.referenceNumber !== undefined ? draft.referenceNumber : file.referenceNumber
        } : {})
      };
    });
    const elsewhere = read.connections.some((c) => !c.elsewhere) ? undefined : read.connections.find((c) => c.elsewhere && c.isFolderRoot && !c.disconnectedAt);
    return { entries, connections: read.connections, stages: read.stages, toSend: read.toSend, elsewhere: elsewhere ? { name: elsewhere.displayName, connectionId: elsewhere.connectionId } : null };
  }, [accountIdState, desktopBridge, readSection, savedDrafts]);

  /** Details written on this computer without a connection go to the server now. A change by someone else in between is shown, never overwritten. */
  const sendingDetails = useRef(false);
  const sendDetails = async (contextId: string, waiting: Awaited<ReturnType<typeof readFiles>>['toSend']) => {
    if (!desktopBridge || sendingDetails.current) return 0;
    sendingDetails.current = true;
    let sent = 0;
    try {
      for (const { inclusionId, localId, displayName, patch, baseFieldRevisions } of waiting) {
        try {
          const saved = await webApiClient.updateInclusionMetadata(inclusionId, { ...patch as DetailPatch, baseFieldRevisions });
          await desktopBridge.updateSourceMetadata({ inclusionId: localId, contextId, ...patch as DetailPatch, serverFieldRevisions: saved.fieldRevisions });
          sent += 1;
        } catch (err) {
          if (!(err instanceof ApiClientError)) break;
          if (err.statusCode !== 409 || !err.details) continue;
          if (openFilesId.current === contextId) {
            setWorkSpaceConflict({
              inclusionId, fileName: displayName, conflictingFields: (err.details.conflictingFields as string[]) ?? ['metadata'], authoritativeRevision: Number(err.details.authoritativeRevision ?? 1),
              authoritativeContent: err.details.authoritativeContent as WorkSpaceConflictPrompt['authoritativeContent'], localPatch: patch as DetailPatch
            });
          }
          break;
        }
      }
    } finally {
      sendingDetails.current = false;
    }
    return sent;
  };

  const sendDetailsRef = useRef(sendDetails);
  sendDetailsRef.current = sendDetails;

  /** The place whose files are on screen. An answer for another place comes too late and is dropped. */
  const openFilesId = useRef<string | null>(null);
  /** Only the newest answer counts. An older one can arrive late, and would take back what was just written. */
  const filesRead = useRef(0);
  const refreshProjectWorkSpace = useCallback(
    async (contextId: string, incHidden = workSpaceIncludeHidden) => {
      const read = (filesRead.current += 1);
      setWorkSpaceLoading(true);
      setWorkSpaceActionError(null);
      const open = () => openFilesId.current === contextId && filesRead.current === read;
      try {
        const found = await readFiles(contextId, incHidden);
        if (!open()) return;
        setWorkSpaceEntries(found.entries);
        setWorkSpaceConnections(found.connections);
        if (found.stages) setWorkSpaceApprovedStages(found.stages);
        setFolderElsewhere(found.elsewhere);
        if (found.toSend.length && !isOffline) void sendDetails(contextId, found.toSend).then((sent) => { if (sent && openFilesId.current === contextId) void refreshWorkSpaceRef.current(contextId); });
        setNotLoadedOffline(false);
      } catch (err) {
        if (!open()) return;
        if (offlineNow.current || !navigator.onLine) setNotLoadedOffline(true);
        else setWorkSpaceActionError(err instanceof Error ? err.message : 'The files could not be loaded.');
      } finally {
        if (open()) setWorkSpaceLoading(false);
      }
    },
    [isOffline, workSpaceIncludeHidden, readFiles]
  );

  useEffect(() => {
    const place = stage !== 'workspace' ? null : route.view === 'workspace' ? accountIdState : route.view === 'project' ? route.projectId : null;
    if (openFilesId.current !== place) {
      // Nothing of one place shows in the next, not even for a moment.
      openFilesId.current = place;
      setWorkSpaceEntries([]);
      setWorkSpaceConnections([]);
      setWorkSpaceActionError(null);
      setWorkSpaceLoading(false);
      setFolderElsewhere(null);
    }
    if (stage !== 'workspace' || route.view !== 'project') {
      setProjectTeamData(null);
      setProjectTeamError(null);
      setTemporaryDashboardFilter(null);
      if (place) void refreshProjectWorkSpace(place);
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
  }, [stage, routePage, accountIdState, isOffline, refreshProjectTeam, refreshProjectWorkSpace]);

  const openProjectId = stage === 'workspace' && route.view === 'project' ? route.projectId : null;
  useEffect(() => {
    if (!accountIdState || !orgId) { setRecentProjectIds([]); return; }
    const key = `cwos_recent_projects:${accountIdState}:${orgId}`;
    let ids: string[] = [];
    try { ids = JSON.parse(localStorage.getItem(key) ?? '[]') as string[]; } catch { /* a convenience only */ }
    if (openProjectId) {
      ids = [openProjectId, ...ids.filter((id) => id !== openProjectId)].slice(0, 8);
      try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* a convenience only */ }
    }
    setRecentProjectIds(ids);
  }, [accountIdState, orgId, openProjectId]);

  useEffect(() => {
    if (stage !== 'workspace' || !(route.view === 'projects_browser' || (route.view === 'workspace' && !inOthers(route))) || isOffline) return;
    let current = true;
    webApiClient.getProjectFacts().then(({ facts }) => { if (current) setProjectFacts(new Map(facts.map((fact) => [fact.projectId, fact]))); }, () => undefined);
    return () => { current = false; };
  }, [stage, route.view, inOthers(route), isOffline, projectList]);

  const refreshWorkSpaceRef = useRef(refreshProjectWorkSpace);
  refreshWorkSpaceRef.current = refreshProjectWorkSpace;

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
        setShowOrgNameOnHome(Boolean(m.showOrgNameOnHome));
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
          showOrgNameOnHome: Boolean(m.showOrgNameOnHome),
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
        const target = routeOfPath(targetPath) ?? { view: 'home' as const };
        setRoute(target.view === 'org_settings' && target.tab === 'management' && m?.role !== 'owner' ? { ...target, tab: 'general' } : target);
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
          setShowOrgNameOnHome(Boolean(data.activeMembership.showOrgNameOnHome));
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

  /**
   * Pages for the time without a connection. After a change of access only those of Projects that are still open stay, and
   * the pages everyone uses are read ahead. Projects, Boards and Meetings are there once they were opened on this device.
   */
  const keptFor = useRef('');
  const keepPages = useCallback((authority: string, permitted: LocalProject[]) => {
    const access = `${authority} ${permitted.map((p) => `${p.id}:${p.effectiveAccess ?? ''}`).sort().join()}`;
    if (keptFor.current === access) return;
    keptFor.current = access;
    void (async () => {
      // Kept on the device too, so a change that happened while the app was closed counts.
      if ((await lastSeen.read(ACCESS_PAGE)) !== access) {
        await lastSeen.keepOnly(new Set(permitted.map((p) => p.id)));
        lastSeen.write(ACCESS_PAGE, access);
      }
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const reads: Array<() => Promise<unknown>> = [
        () => webApiClient.getScheduleViewPreferences('my_work').then((prefs) => webApiClient.listMyWorkSchedule(prefs.showCancelled)), () => webApiClient.listReminders(),
        () => webApiClient.listMyWorkMeetings(false).then(async ({ upcoming }) => { for (const meeting of upcoming.slice(0, 5)) await webApiClient.getMeetingWorkspace(meeting.id); }),
        () => webApiClient.listContactPeople(), () => webApiClient.listContactPeople('active'), () => webApiClient.listContactPeople('archived'), () => webApiClient.listContactCompanies('active'), () => webApiClient.listContactCompanies('archived'), () => webApiClient.listDuplicateFlags(),
        () => webApiClient.listPersonalBoards(), () => webApiClient.listVisualBoards(), () => webApiClient.listBoardTemplates(), () => webApiClient.listActiveMembers(), () => webApiClient.listTeams({}),
        () => webApiClient.getOrganisationLibrary(Boolean(desktopBridge)), () => webApiClient.getLibraryPreferences('organisation_library')
      ];
      for (const read of reads) {
        if (keptFor.current !== access || offlineNow.current) return;
        await read().catch(() => undefined);
      }
    })();
  }, [desktopBridge]);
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
        setShowOrgNameOnHome(Boolean(m.showOrgNameOnHome));
        const authority = [m.membershipId, m.activationGeneration, m.role, m.authorizationEpoch].join('/');
        const accessChanged = Boolean(knownAuthority.current && knownAuthority.current !== authority);
        if (accessChanged) {
          stopAnswers();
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
            showOrgNameOnHome: Boolean(m.showOrgNameOnHome),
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
            keepPages(authority, permitted);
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
          forgetConversations();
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
  }, [stage, isOffline, membershipId, desktopBridge, resetSession, markList, keepPages]);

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
    let lastIdsKey = '';
    const pollNotifications = () => {
      void webApiClient
        .listConsolidatedNotifications()
        .then((res) => {
          if (!active) return;
          setConsolidatedNotices(res.notifications);
          const nextIdsKey = res.notifications.slice(0, 10).map((n) => `${n.id}:${n.readAt ?? ''}`).join('|');
          // When new notifications arrive, quietly refresh the active workspace so Tasks, Boards, Meetings & Schedule update without manual refresh.
          if (lastIdsKey && nextIdsKey !== lastIdsKey) {
            void syncWorkspaceState();
          }
          lastIdsKey = nextIdsKey;
        })
        .catch(() => {
          // Keep last known notifications on transient poll failure
        });
    };
    pollNotifications();
    const timer = window.setInterval(pollNotifications, 3000);
    window.addEventListener('focus', pollNotifications);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', pollNotifications);
    };
  }, [stage, membershipId, isOffline, notificationsOpen, role, bootstrap?.activeMembership?.authorizationEpoch, syncWorkspaceState]);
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
              ? 'You cancelled the sign-in.'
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
              shownTermsVersion?: string;
              inviteToken: string | null;
              deepLinkPath: string | null;
            };
            if (saved.state !== initialIntent.callbackState) {
              if (!active) return;
              setAuthError('The sign-in could not be checked. Sign in again.');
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
                shownTermsVersion: saved.shownTermsVersion,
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
              setShowOrgNameOnHome(Boolean(hint.showOrgNameOnHome));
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
              updateRoute(routeOfPath(initialIntent.deepLinkPath ?? '/') ?? { view: 'home' });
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
          if ((deskAuth.authenticated || (deskAuth.status === 'expired' && deskAuth.accountId)) && deskAuth.emailVerified && leaseState?.valid && !leaseState.locked) {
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
            updateRoute(routeOfPath(initialIntent.deepLinkPath ?? '/') ?? { view: 'home' });
            setStage('workspace');
            return;
          }
        }

        if (!active) return;
        setStage('entry');
      } catch {
        if (!active) return;
        if (initialIntent.inviteToken) {
          setInvitationLookup({ status: 'unavailable', message: 'The server is unavailable. Check your network connection and try again.' });
          setStage('invitation');
          return;
        }
        setStage('entry');
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  /** Where people get the desktop app, when this installation names a place. */
  const [appDownload, setAppDownload] = useState<string | null>(null);
  const [officeWebAddress, setOfficeWebAddress] = useState<string | null>(null);
  const [entryTerms, setEntryTerms] = useState<TermsDocument | null>(null);
  const [auth0Configured, setAuth0Configured] = useState(false);
  const [demoPeople, setDemoPeople] = useState<DemoPeople | null>(null);
  useEffect(() => {
    if (stage === 'entry') void webApiClient.getEntryConfig().then((r) => {
      setEntryTerms(r.terms);
      setDemoPeople(r.demo ?? null);
      setAuth0Configured(Boolean(r.auth0Configured));
    }, () => undefined);
  }, [stage]);
  useEffect(() => {
    void webApiClient.getEntryConfig().then((r) => {
      if (desktopBridge) setSharedAddress({ web: r.webAddress?.startsWith('https://') ? r.webAddress : null });
      else setAppDownload(r.desktopDownload?.startsWith('https://') ? r.desktopDownload : null);
      if (!desktopBridge && r.officeServer && r.webAddress === location.origin) setOfficeWebAddress(r.webAddress);
    }, () => undefined);
    if (desktopBridge) setSharedAddress({ desktop: true });
  }, [desktopBridge]);
  const copyLink = useCallback((path: string) => {
    navigator.clipboard.writeText(linkTo(path)).then(() => showToast(LINK_COPIED), () => showToast('The link could not be copied.'));
  }, []);
  copyLinkRef.current = copyLink;

  const signInMethods: SignInMethod[] = bootstrap?.account.linkedProviders?.length ? [...bootstrap.account.linkedProviders] : ['email_password'];
  const startProviderProof = async (proof: PendingProof) => {
    const redirectUri = isPhoneApp() ? PHONE_RETURN : `${window.location.origin}/auth/callback`;
    const challenge = await webApiClient.startPkce({ provider: proof.provider, mode: 'signin', redirectUri, promptLogin: true });
    sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify({ proof, codeVerifier: challenge.codeVerifier, state: challenge.state, redirectUri }));
    if (isPhoneApp()) await signInOnPhone(challenge.authorizationUrl, () => sessionStorage.removeItem(PKCE_STORAGE_KEY));
    else window.location.assign(challenge.authorizationUrl);
  };
  /** Loads the person's current account and role from the server, and moves to the page that fits. */
  const reloadAuthority = async () => {
    await applyBootstrap(await webApiClient.getBootstrap(), null);
  };

  const handleProviderAuth = async (method: AuthEntryMethod) => {
    setAuthError(null);
    // The sign-up page names the terms. Someone quick may press before their version has arrived.
    const shownTermsVersion = authMode === 'signup' ? (entryTerms ?? await webApiClient.getEntryConfig().then((r) => r.terms, () => null))?.version : undefined;
    if (desktopBridge) {
      setSubmitting(true);
      setAwaitingBrowserAuth(true);
      try {
        let res = await desktopBridge.startDesktopAuth({
          provider: method,
          mode: authMode,
          deepLinkPath: pendingDeepLink ?? undefined,
          inviteToken: pendingInviteToken ?? undefined,
          shownTermsVersion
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
        setAuthError(err instanceof Error ? err.message : 'The browser could not be opened to sign in. Try again.');
      } finally {
        setAwaitingBrowserAuth(false);
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const redirectUri = isPhoneApp() ? PHONE_RETURN : `${window.location.origin}/auth/callback`;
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
          shownTermsVersion,
          inviteToken: pendingInviteToken,
          deepLinkPath: pendingDeepLink
        })
      );
      if (isPhoneApp()) await signInOnPhone(challenge.authorizationUrl, () => { sessionStorage.removeItem(PKCE_STORAGE_KEY); setSubmitting(false); });
      else window.location.assign(challenge.authorizationUrl);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'The sign-in provider could not be reached. Try again.');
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
          : 'The account could not be made. Check your details, or sign in if you already have one.'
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
      setShowOrgNameOnHome(false);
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
      forgetConversations();
      setUserPins([]);
      setActivePinId(null);
      updateRoute({ view: 'home' });
      forgetPlaces();
      scrollByPath.current.clear();
      setListStates({});

      setProjects([]);
      setSections([]);
      setSubsections([]);
      setSavedDrafts([]);
      setSyncConflicts([]);
      setQuarantinedItems([]);
      setWorkSpaceEntries([]);
      setWorkSpaceConnections([]);
      setProjectFacts(undefined);
      setWorkSpaceApprovedStages([]);
      setOrgStageSettings([]);
      setOrgManagedConnections([]);
      setWorkSpaceConflict(null);
      setTemporaryDashboardFilter(null);
      setUserPins([]);
      setAuthError(null);
      setPendingDeepLink(null);
      window.history.replaceState(null, '', switchInvite ? '/?signin=1#invite=' + encodeURIComponent(switchInvite) : '/');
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
          : 'The Organisation could not be created. The name is kept. Try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (acceptTarget: { token?: string; orgId?: string; inviteId?: string }) => {
    setSubmitting(true);
    try {
      await webApiClient.acceptInvitation(acceptTarget);
      const freshBootstrap = await webApiClient.getBootstrap(pendingDeepLink ?? undefined);
      setPendingInviteToken(null);
      setInvitationLookup(null);
      window.history.replaceState(null, '', '/');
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

  /** Whether hidden files are shown stays as it is while a list is read again after a change. */
  const hiddenShown = useRef<Partial<Record<FileScope, boolean>>>({});
  const rememberHidden = (scope: FileScope, hiddenToo?: boolean) => (hiddenShown.current[scope] = hiddenToo ?? hiddenShown.current[scope] ?? false);
  const refreshProjectDocuments = useCallback(
    async (projectId: string, hiddenToo?: boolean) => {
      const includeHidden = rememberHidden('project_documents', hiddenToo);
      try {
        const [read, prefs] = await Promise.all([
          readSection('project_documents', projectId, includeHidden),
          webApiClient.getProjectDocumentsPreferences().catch(() => DEFAULT_PROJECT_DOCUMENTS_PREFERENCES)
        ]);
        setProjectDocumentsPrefs(prefs);
        const entries = read.files.map((file) => ({ ...file, physicalIdentityId: file.sourceIdentityId, isDisconnected: false }));
        setProjectDocumentsConnsByProj((prev) => ({ ...prev, [projectId]: read.connections }));
        setProjectDocumentsEntriesByProj((prev) => ({ ...prev, [projectId]: entries }));
        setOverviewAllDocsByProj((prev) => ({ ...prev, [projectId]: entries.filter((entry) => !entry.hiddenFromSection).map((entry) => ({ ...entry, hasDuplicateName: false })) }));
        markList(`overview:${projectId}`, 'ready');
      } catch {
        // The last list stays on screen.
        markList(`overview:${projectId}`, 'error');
      }
    },
    [desktopBridge, isOffline, markList, readSection]
  );

  const refreshProjectOverview = useCallback(
    async (projectId: string) => {
      setUntitledNoteDraft(loadLocalUntitledNoteDraft(projectId));
      const documents = refreshProjectDocuments(projectId);
      if (isOffline) return documents;
      try {
        const [overviewRes] = await Promise.all([webApiClient.getProjectOverview(projectId), documents]);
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
        setNoteEditorsByProj((prev) => ({ ...prev, [projectId]: overviewRes.noteEditors }));
        setNotesViewPreferences(overviewRes.preferences);
        setOverviewAttachDefaultByProj((prev) => ({
          ...prev,
          [projectId]: overviewRes.attachmentDefault
        }));
        markList(`overview:${projectId}`, 'ready');
      } catch {
        // Offline or restricted — keep local cache intact
        markList(`overview:${projectId}`, 'error');
      }
    },
    [isOffline, markList, refreshProjectDocuments]
  );

  const readLibrary = useCallback(async (scope: 'organisation_library' | 'project_library', contextId: string, hiddenToo?: boolean) => {
    const includeHidden = rememberHidden(scope, hiddenToo);
    const [read, prefs] = await Promise.all([
      readSection(scope, contextId, includeHidden),
      webApiClient.getLibraryPreferences(scope).catch(() => DEFAULT_LIBRARY_VIEW_PREFERENCES)
    ]);
    if (read.toSend.length && !isOffline) void sendDetailsRef.current(contextId, read.toSend);
    return {
      prefs, connections: read.connections,
      entries: read.files.map((file): LibraryEntry => ({
        ...file, sectionScope: scope, physicalIdentityId: file.sourceIdentityId, isDisconnected: false, description: file.isDirectory ? null : file.description,
        descriptionRowRevision: file.rowRevision, descriptionUpdatedAt: file.updatedAt, descriptionUpdatedBy: file.updatedBy
      }))
    };
  }, [isOffline, readSection]);
  const refreshOrgLibrary = useCallback(
    async (includeHidden?: boolean) => {
      if (!orgId) return;
      try {
        const { entries, connections, prefs } = await readLibrary('organisation_library', orgId, includeHidden);
        if (prefs) setOrgLibraryPrefs(prefs);
        setOrgLibraryConnections(connections);
        setOrgLibraryEntries(entries);
        markList('library', 'ready');
      } catch {
        // The last list stays on screen.
        markList('library', 'error');
      }
    },
    [desktopBridge, isOffline, markList, orgId, readLibrary]
  );

  const refreshProjectLibrary = useCallback(
    async (projectId: string, includeHidden?: boolean) => {
      try {
        const { entries, connections, prefs } = await readLibrary('project_library', projectId, includeHidden);
        if (prefs) setProjectLibraryPrefs(prefs);
        setProjectLibraryConnsByProj((prev) => ({ ...prev, [projectId]: connections }));
        setProjectLibraryEntriesByProj((prev) => ({ ...prev, [projectId]: entries }));
        markList(`library:${projectId}`, 'ready');
      } catch {
        // The last list stays on screen.
        markList(`library:${projectId}`, 'error');
      }
    },
    [desktopBridge, isOffline, markList, readLibrary]
  );

  // Files change outside Creative Work OS, so the folders on screen are read again when the page opens and when the person returns to the window.
  const openSection = useMemo((): FilesOnScreen | null => {
    if (stage !== 'workspace') return null;
    if (route.view === 'workspace') return accountIdState ? { id: accountIdState, scope: 'personal_workspace' } : null;
    if (route.view === 'library') return orgId ? { id: orgId, scope: 'organisation_library' } : null;
    if (route.view !== 'project' || route.dashboardOpen) return null;
    const scope = route.destination === 'work_space' ? 'work_space' : route.destination === 'documents' || route.destination === 'about' ? 'project_documents' : route.destination === 'project_library' ? 'project_library' : null;
    return scope && { id: route.projectId, scope };
  }, [stage, routePage, accountIdState, orgId]);
  const refreshSection = (place: FilesOnScreen, includeHidden?: boolean) =>
    place.scope === 'organisation_library' ? refreshOrgLibrary(includeHidden) : place.scope === 'project_library' ? refreshProjectLibrary(place.id, includeHidden)
      : place.scope === 'project_documents' ? refreshProjectDocuments(place.id, includeHidden) : refreshProjectWorkSpace(place.id, includeHidden).then(() => undefined);
  const openSectionRef = useRef(openSection);
  openSectionRef.current = openSection;
  const refreshSectionRef = useRef(refreshSection);
  refreshSectionRef.current = refreshSection;
  useEffect(() => desktopBridge?.onFilesChanged?.(() => { if (openSectionRef.current) void refreshSectionRef.current(openSectionRef.current); }), [desktopBridge]);
  /** Reads the real folders again. True when there is a folder to read. */
  const readFoldersAgain = useCallback(async (contextId: string, sectionScope: FileScope) => {
    if (!desktopBridge) return false;
    const { connections } = await desktopBridge.listSourceConnections({ contextId, sectionScope });
    const folders = connections.filter((c) => c.isFolderRoot && c.state !== 'disconnected');
    await Promise.all(folders.map((c) => desktopBridge.observeSource({ connectionId: c.connectionId }).catch(() => undefined)));
    return folders.length > 0;
  }, [desktopBridge]);
  useEffect(() => {
    if (!desktopBridge || !openSection) return;
    let current = true, reading = false;
    const readAgain = async () => {
      if (reading) return;
      reading = true;
      try {
        if ((await readFoldersAgain(openSection.id, openSection.scope)) && current) await refreshSectionRef.current(openSection);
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
  }, [desktopBridge, openSection, readFoldersAgain]);

  const [duplicateFlags, setDuplicateFlags] = useState<DuplicateFlag[]>([]);
  const refreshContactsDirectory = useCallback(async () => {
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
    setRoute(
      projectId && projects.some((p) => p.id === projectId)
        ? { view: 'project', origin: 'projects', projectId, destination: 'project_tasks', dashboardOpen: false, item: taskId }
        : { view: 'my_work', section: 'tasks', item: taskId }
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
      openMeeting(item.refId, projectId);
      return;
    }
    if (projectId) {
      setRoute({ view: 'project', origin: 'projects', projectId, destination: item.refKind === 'note' ? 'notes' : 'work_space', dashboardOpen: false, item: item.refKind === 'note' ? item.refId : undefined });
    }
  };

  const openRecordId = ('item' in route ? route.item : undefined) ?? null;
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
          viewer={{ accountId: accountIdState, membershipId, orgId, displayName: profileName }}
          orgLifecycle={orgLifecycle}
          isOffline={isOffline}
          store={taskStore}
          onSync={syncWorkspaceState}
          openTaskId={openRecordId}
          onOpenTask={openItem}
          accessVersion={accessVersion}
          drillDown={taskDrillDown}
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

  const [scheduleTab, setScheduleTab] = useState<'calendar' | 'reminders'>('calendar');
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(null);
  const openScheduleItem = (itemId: string, projectId: string | null = null) => {
    setRoute(projectId ? { view: 'project', origin: 'projects', projectId, destination: 'project_schedule', dashboardOpen: false, item: itemId } : { view: 'my_work', section: 'schedule', item: itemId });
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
        setScheduleReminders(remRes);
      } else {
        const [res, remRes] = await Promise.all([
          webApiClient.listMyWorkSchedule(prefs.showCancelled),
          webApiClient.listReminders()
        ]);
        if (superseded()) return;
        setScheduleItems(res.items);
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
    const inProject = (destination: ProjectDestination, item?: string) => setRoute({ view: 'project', origin: 'projects', projectId: projectId!, destination, dashboardOpen: false, item });
    if (sourceType === 'file_content' && item.physicalSourceIdentityId && desktopBridge) {
      void openOnComputer(desktopBridge, { sourceIdentityId: item.physicalSourceIdentityId, contextId: projectId ?? (item.section === 'organisation_library' ? orgId! : accountIdState!) }).catch((cause: unknown) => showToast(cause instanceof Error ? cause.message : 'The file could not be opened.'));
    } else if (sourceType === 'task') openTask(id, projectId);
    else if (sourceType === 'meeting') openMeeting(id, projectId);
    else if (sourceType === 'event') openScheduleItem(id, projectId);
    else if (sourceType === 'member' || sourceType === 'team') setRoute({ view: 'people', list: sourceType === 'team' ? 'teams' : 'members', item: id });
    else if (sourceType === 'person_contact' || sourceType === 'company_contact') setRoute({ view: 'contacts', list: sourceType === 'company_contact' ? 'companies' : 'people', item: id });
    else if (sourceType === 'personal_board') setRoute({ view: 'my_work', section: 'boards', item: id });
    else if (item.section) void handleOpenQuickAccessItem({ id: '', targetKind: 'work_space_file', targetId: id, projectId, label: item.sourceTitle ?? '', sectionScope: item.section });
    else if (sourceType === 'project_note') inProject('notes', id);
    else if (projectId) inProject(sourceType === 'project' ? 'work_space' : 'about');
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
      openItemId={openRecordId}
      onCopyLink={(itemId) => copyLink(`/my-work/schedule/${itemId}`)}
      onOpenItem={openItem}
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
        } else {
          const res = await webApiClient.listMyWorkMeetings(includeCancelled);
          if (superseded()) return;
          setMeetingsUpcoming(res.upcoming);
          setMeetingsPast(res.past);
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
      void refreshMeetings();
      void refreshSchedulePeople().catch(() => undefined);
    }
  }, [stage, isOffline, meetingsScopeActive, meetingsScopeProjectId, refreshMeetings, refreshSchedulePeople]);
  const openMeetingId = meetingsScopeActive ? openRecordId : null;
  useEffect(() => { if (stage === 'workspace') void selectMeeting(openMeetingId); }, [stage, openMeetingId, selectMeeting]);

  const assignShortcut = React.useRef(shortcutPreferences.assign);
  assignShortcut.current = shortcutPreferences.assign;
  const chooseShortcutKey = useCallback((command: WorkspaceShortcut, key: Parameters<typeof shortcutPreferences.assign>[1]) =>
    setShortcutPreferenceError(!assignShortcut.current(command, key)), []);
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
      ? { view: 'project', origin: 'my_work', projectId, destination: 'project_meetings', dashboardOpen: false, item: meetingId } : { view: 'my_work', section: 'meetings', item: meetingId };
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
      viewerMembershipId={membershipId}
      canCreate={
        orgLifecycle !== 'restricted' &&
        (scope === 'my_work' ||
          proj?.effectiveAccess === 'edit' ||
          proj?.effectiveAccess === 'full')
      }
      isRestricted={orgLifecycle === 'restricted' || isOffline}
      upcoming={meetingsUpcoming}
      past={meetingsPast}
      activeMeeting={activeMeetingWorkspace}
      projects={projects.map((p) => ({
        projectId: p.id,
        name: p.name,
        canEdit: p.effectiveAccess === 'edit' || p.effectiveAccess === 'full'
      }))}
      onSelectMeeting={(meetingId) => openItem(meetingId)}
      people={schedulePeople}
      actions={meetingActions}
      onSaveContent={async (meetingId, docKind, contentHtml, expectedRevision, mentionMembershipIds) => {
        // The page keeps its own text while someone writes, so only the new revision is needed here.
        const saved = await webApiClient.updateMeetingContent(meetingId, { docKind, contentHtml, expectedRevision, mentionMembershipIds });
        setActiveMeetingWorkspace((current) => (current?.meeting.id !== meetingId ? current : {
          ...current, ...(docKind === 'agenda' ? { agendaHtml: contentHtml, agendaRevision: saved.revision } : { minutesHtml: contentHtml, minutesRevision: saved.revision })
        }));
        if (docKind === 'minutes') {
          const written = Boolean(stripRichTextToPlainText(contentHtml).trim());
          const mark = (list: ScheduleItemSummary[]) => list.map((m) => (m.id === meetingId ? { ...m, hasMinutes: written } : m));
          setMeetingsPast(mark); setMeetingsUpcoming(mark);
        }
        return saved;
      }}
      onCreateTaskFromLine={async (meetingId, input) => {
        const created = await webApiClient.createTask({ ...input });
        await webApiClient.linkMeetingTask(meetingId, created.task.id);
        await selectMeeting(meetingId);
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
      onCopyLink={(meetingId) => navigator.clipboard.writeText(linkTo(`/my-work/meetings/${meetingId}`))}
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

  const boardItemToShow = useRef<string | null>(null);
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

  const openBoardId = route.view === 'my_work' && route.section === 'boards' ? route.item ?? null : null;
  useEffect(() => {
    if (stage !== 'workspace') return;
    // A card found by search is brought into view once, on the Board that holds it.
    void openVisualBoard(openBoardId, boardItemToShow.current);
    boardItemToShow.current = null;
  }, [stage, openBoardId, openVisualBoard]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'my_work' && route.section === 'boards') {
      void refreshPersonalBoards();
    }
  }, [stage, routePage, refreshPersonalBoards]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'contacts') {
      void refreshContactsDirectory();
    } else if (stage === 'workspace' && route.view === 'project' && route.destination === 'contacts') {
      void refreshProjectContacts(route.projectId);
    }
  }, [stage, routePage, refreshContactsDirectory, refreshProjectContacts]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'library') {
      void refreshOrgLibrary(false);
    } else if (stage === 'workspace' && route.view === 'project' && route.destination === 'project_library') {
      void refreshProjectLibrary(route.projectId, false);
    }
  }, [stage, routePage, refreshOrgLibrary, refreshProjectLibrary]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'project' && ['about', 'notes', 'documents'].includes(route.destination)) {
      void refreshProjectOverview(route.projectId);
      if (!isOffline) void refreshKept(route.projectId).catch(() => undefined);
    }
  }, [stage, routePage, isOffline, refreshProjectOverview, refreshKept]);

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
      setAboutStatusMessage('Saved on this computer');
      if (isOffline) return;
      await syncWorkspaceState();
      const kept = (await desktopBridge.listLocalRecords().catch(() => [])).find((r) => r.recordKind === 'project_about' && r.recordId === projectId);
      if (kept?.syncState === 'conflict') setAboutSaveStatus('conflict');
      else if (kept?.syncState === 'server_accepted') {
        setAboutSaveStatus('synced');
        setAboutStatusMessage(null);
        // The next change builds on what the server has now.
        await refreshProjectOverview(projectId);
      }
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
      setNoteStatusMessage('Saved on this computer');
      // Colleagues get it now, not when something else happens to be sent.
      await syncWorkspaceState();
      const kept = (await desktopBridge.listLocalRecords().catch(() => [])).find((r) => r.recordKind === 'project_note' && r.recordId === params.id);
      if (kept?.syncState === 'server_accepted') { setNoteSaveStatus('synced'); setNoteStatusMessage(null); }
      else if (kept?.syncState === 'conflict') setNoteSaveStatus('conflict');
      return {
        id: params.id,
        projectId: params.projectId,
        title: trimmedTitle,
        content: params.content,
        categoryId: params.categoryId,
        categoryName: catName,
        lifecycle: 'active',
        rowRevision: kept?.rowRevision ?? params.baseRevision,
        updatedAt: kept?.updatedAt ?? new Date().toISOString(),
        syncState: kept?.syncState ?? 'pending_local'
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

  const libraryHere = route.view === 'library' ? { folder: route.folder, item: route.item, entries: orgLibraryEntries }
    : route.view === 'project' && route.destination === 'project_library' && !route.dashboardOpen ? { folder: route.folder, item: route.item, entries: projectLibraryEntriesByProj[route.projectId] ?? NO_LIBRARY } : null;
  const libraryTree = useMemo(() => buildLibraryTree(libraryHere?.entries ?? NO_LIBRARY, 'name_asc', Boolean(libraryHere?.folder)), [libraryHere?.entries, Boolean(libraryHere?.folder)]);
  const openFolders = (route.view === 'project' && route.destination === 'work_space' && !route.dashboardOpen) || route.view === 'workspace' ? folderTrail(workSpaceEntries, workSpaceConnections, route.folder)
    : libraryHere ? libraryTrail(libraryTree, libraryHere).map((node) => ({ id: node.entry.inclusionId, name: node.entry.displayName })) : [];
  /** The one folder of a Library, open without a click. It is named in the path, and is no step of its own for Back. */
  const onlyFolder = libraryHere && !openFolders.length ? onlyLibraryFolder(libraryTree) : undefined;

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
  const [limiting, setLimiting] = useState<{ inclusionId: string; displayName: string } | null>(null);
  const [windowsFolders, setWindowsFolders] = useState<WindowsFolder[] | null>(null);
  const readWindowsFolders = useCallback(async () => {
    const now = await desktopBridge?.getWindowsAccess?.();
    setWindowsFolders(now?.supported ? now.folders : null);
  }, [desktopBridge]);
  // What Windows says is read again on each page with files, because the app sets it in the background.
  useEffect(() => { if (stage === 'workspace') void readWindowsFolders().catch(() => undefined); }, [readWindowsFolders, stage, route.view, 'destination' in route ? route.destination : null]);
  const folderAccess = useMemo<FolderAccessTools | null>(() => (isOffline || orgLifecycle !== 'active' ? null : {
    open: ({ inclusionId, displayName }) => setLimiting({ inclusionId, displayName }),
    windows: windowsFolders ? { folders: windowsFolders, set: async (connectionId, on) => { try { await desktopBridge!.setWindowsAccess({ connectionId, on }); } finally { await readWindowsFolders(); } } } : undefined
  }), [desktopBridge, isOffline, orgLifecycle, readWindowsFolders, windowsFolders]);
  const [summarising, setSummarising] = useState<RecordRef | null>(null);
  const submitQueryRef = useRef(submitQuery);
  submitQueryRef.current = submitQuery;
  const canSummarise = Boolean(askCapabilities?.enabled) && !isOffline;
  const recordTools = useMemo((): RecordTools => ({
    ...(isOffline ? {} : { findRelated: ({ kind, id, title }) => submitQueryRef.current(`Find related: ${title}`.slice(0, 400), undefined, { related: { kind, id } }) }),
    ...(canSummarise ? { summarise: setSummarising } : {})
  }), [isOffline, canSummarise]);
  /** Set while someone chooses what to attach. */
  const [attaching, setAttaching] = useState<((chosen: { files: ComposerFile[]; records: ComposerRecord[] }) => void) | null>(null);
  const aiReady = Boolean(askCapabilities?.enabled) && orgLifecycle === 'active' && !isOffline;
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
  const guideOffer = (
    <HomeGuideSlot
      onboarding={onboarding.state}
      guideOpen={guideOpen}
      stepCount={guideSteps.length}
      onStart={() => { onboarding.update({ guide: 'active', step: 0 }); openGuideStep(0); }}
      onContinue={() => openGuideStep(onboarding.state?.step ?? 0)}
      onSkip={() => endGuide('skipped')}
    />
  );

  const openSearchResultRef = useRef(openSearchResult);
  openSearchResultRef.current = openSearchResult;
  const projectNameOf = (id: string) => projects.find((p) => p.id === id)?.name;
  const projectNameRef = useRef(projectNameOf);
  projectNameRef.current = projectNameOf;
  const composerServices = useMemo((): ComposerServices => ({
    attachments: askCapabilities && { ...askCapabilities, enabled: askCapabilities.enabled && !isOffline, reason: isOffline ? 'Connect to the internet to attach something.' : askCapabilities.reason },
    asks: aiReady,
    drafts: drafts.current,
    attachFromWorkspace: () => new Promise((resolve) => setAttaching(() => resolve)),
    suggest: async (query, signal) => {
      if (isOffline) return [];
      const { evidence } = await webApiClient.queryWorkspace(query, undefined, false, signal);
      return rankResults(evidence, query).slice(0, 6).map((item) => ({
        id: item.sourceRecordId, title: item.sourceTitle ?? 'Untitled', icon: <ResultIcon item={item} />, open: () => openSearchResultRef.current(item),
        about: [kindName(item), item.projectId && item.sourceType !== 'project' ? projectNameRef.current(item.projectId) : undefined].filter(Boolean).join(' · ')
      }));
    }
  }), [askCapabilities, isOffline, aiReady]);

  const aiConversations = useMemo(() => threads.filter((thread) => thread.turns.length).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((thread) => ({
    id: thread.id, title: thread.title, pinned: thread.pinned, text: thread.turns.flatMap((turn) => [turn.query, turn.answer ?? '', ...turn.evidence.map((item) => item.sourceTitle ?? '')]).join('\n')
  })), [threads]);

  // A tip belongs to the page that is open. It is done once closed, or once the person moves on.
  const tipPage = route.view === 'my_work' ? (route.section === 'boards' && route.item ? '' : route.section)
    : route.view === 'projects_browser' ? 'projects'
    : route.view === 'project' ? (route.destination === 'work_space' && !route.dashboardOpen ? 'work_space' : '')
    : route.view === 'contacts' && route.item ? '' : route.view;
  const tipsSeen = onboarding.state?.tipsSeen ?? [];
  /** The offer of the guide stands on these pages. A tip waits until it is gone, so a new person meets one thing at a time. */
  const guideOffered = (route.view === 'workspace' || route.view === 'projects_browser') && (onboarding.state?.guide === 'new' || onboarding.state?.guide === 'active');
  const tipKey = onboarding.state?.enabled && !guideOffered && !guideOpen && !aiOver && tipPage in PAGE_TIPS && !tipsSeen.includes(tipPage) ? tipPage : null;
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
            onHostedEmailSignIn={auth0Configured ? () => void handleProviderAuth('email') : undefined}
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
            onBack={authMode === 'signup' ? () => { setAuthError(null); setAuthMode('signin'); } : window.history.length > 1 && !desktopBridge ? () => window.history.back() : undefined}
            awaitingBrowserAuth={awaitingBrowserAuth}
            submitting={submitting}
            isOffline={isOffline}
            hasPreservedInvite={Boolean(pendingInviteToken)}
            hasPreservedDeepLink={Boolean(pendingDeepLink)}
            errorMessage={authError}
            terms={entryTerms}
            demo={demoPeople}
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
            <h1>Sign in with your existing method</h1>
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
            orgLogoUrl={invitationLookup.orgLogoUrl}
            inviterName={invitationLookup.inviterName}
            signedInEmail={invitationLookup.signedInEmail}
            message={invitationLookup.message}
            desktopInvitationUrl={pendingInviteToken && officeWebAddress && invitationLookup.status !== 'unavailable'
              ? 'creativeworkos-demo://invite?' + new URLSearchParams({ server: officeWebAddress, token: pendingInviteToken }).toString()
              : undefined}
            onRetry={pendingInviteToken && invitationLookup.status === 'unavailable' ? () => window.location.reload() : undefined}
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
            <h1>Workspace unavailable</h1>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              This Organisation is pending deletion and cannot be opened. Contact your Organisation Primary Owner or sign out.
            </p>
            <Button variant="secondary" onClick={() => void handleSignOut()}>
              Sign out
            </Button>
          </div>
        ) : stage === 'deep_link_unavailable' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="deep-link-unavailable-view">
            <h1>Destination unavailable</h1>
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
      <ExportDialog
        target={exportTarget}
        projects={browserProjects}
        sections={sections}
        subsections={subsections}
        orgName={orgName ?? 'Creative Work OS'}
        onOpenViewer={(snapshot, fileName) => setCwosViewer({ open: true, snapshot, fileName, loading: false, error: null })}
        onOpenViewerPicker={() => setCwosViewer({ open: true, snapshot: null, fileName: null, loading: false, error: null })}
        onClose={() => setExportTarget(null)}
      />
      <CwosExportViewer
        open={cwosViewer.open}
        snapshot={cwosViewer.snapshot}
        fileName={cwosViewer.fileName}
        loading={cwosViewer.loading}
        error={cwosViewer.error}
        onSelectFile={(file) => void inspectCwosFile(file)}
        onClose={() => setCwosViewer({ open: false, snapshot: null, fileName: null, loading: false, error: null })}
      />
      </PreHomeShell>
    );
  }

  const activePlace: SidebarDestination | null =
    route.view === 'home'
      ? 'home'
      : route.view === 'workspace' || route.view === 'projects_browser' || route.view === 'project'
        ? 'my_work'
        : route.view === 'my_work'
          ? route.section
          : route.view === 'library' || route.view === 'chat'
            ? route.view
            : null;

  const currentProjectId = route.view === 'project' ? route.projectId : undefined;
  const conversation = (
    <WorkspaceConversation
      thread={activeThread}
      about={projectNameOf((activeThread ? projectOfThread(activeThread) : currentProjectId) ?? '')}
      offline={isOffline}
      aiReady={aiReady}
      onPin={(pinned) => setThreads((prev) => prev.map((thread) => (thread.id === ai.conversationId ? { ...thread, pinned } : thread)))}
      onRetryTurn={(turn) => retryTurn(activeThread!, turn)}
      onAskTurnAi={(turn) => retryTurn(activeThread!, turn, true)}
      onOpenHelp={openHelpTopic}
      onOpenSource={openSearchResult}
      onSubmit={(query) => submitQuery(query, undefined, { inWindow: true })}
      projectName={projectNameOf}
      starters={starterPrompts(route, { aiReady, projectName: projectNameOf(currentProjectId ?? ''), activeProjects: projects.filter((p) => (p.lifecycle ?? 'active') === 'active').length })}
      onShowInProject={(item) => setRoute({ view: 'project', origin: 'projects', projectId: item.projectId!, dashboardOpen: false, item: item.sourceRecordId,
        destination: item.section === 'project_documents' ? 'documents' : item.section === 'project_library' ? 'project_library' : 'work_space' })}
      onGo={(place) => {
        setRoute({ view: 'my_work', section: place === 'tasks_today' ? 'tasks' : 'meetings' });
        if (place === 'tasks_today') setTaskDrillDown({ metric: 'due_today' });
      }}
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
      onRemindLater={orgLifecycle !== 'active' || !membershipId ? undefined : async (notice, at) => {
        const [localDate, localTime] = localDateTime(at).split('T') as [string, string];
        // Chat titles name a person. The Reminder says only what kind of thing waits.
        const description = notice.targetKind === 'chat_conversation' ? 'Look at a Chat message' : notice.title;
        const inProject = notice.projectId && projects.some((p) => p.id === notice.projectId) ? notice.projectId : null;
        const source = notice.targetKind === 'task' && notice.targetId ? { sourceKind: 'task', sourceId: notice.targetId }
          : notice.targetKind === 'schedule_item' && notice.targetId ? { sourceKind: (await webApiClient.getScheduleItem(notice.targetId)).item.itemKind, sourceId: notice.targetId }
            : inProject ? { sourceKind: 'project', sourceId: inProject } : { sourceKind: 'standalone', sourceId: null };
        await webApiClient.createReminder({
          ...source, timingKind: 'fixed', description: description.slice(0, 500), localDate, localTime, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          projectId: inProject, recurrenceRule: null, recipientMembershipIds: [membershipId], recipientTeamIds: []
        });
        showToast(`Reminder set for ${formatDateTime(at)}`);
      }}
      onViewAll={undefined}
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
      <strong>{quarantinedItems.length === 1 ? '1 change you made offline was not saved for others' : `${quarantinedItems.length} changes you made offline were not saved for others`}</strong>
      {quarantinedItems.map((q) => (
        <div key={q.opId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
          <span>
            {({ task: 'Task', project: 'Project', project_note: 'Note', project_about: 'About', work_space_metadata: 'File details' } as Record<string, string>)[q.recordKind] ?? 'Change'}: {q.reason}
          </span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <Button
              variant="secondary"
              data-testid={`quarantine-retry-${q.opId}`}
              onClick={() => void handleRetryQuarantinedItem(q)}
            >
              Try again
            </Button>
            <Button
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
  /** In a browser: the Documents of a Project in the desktop app. */
  const documentsInApp = (projectId: string) => (desktopBridge ? undefined : { link: `creativeworkos://open${pathOfRoute({ view: 'project', projectId, destination: 'documents', dashboardOpen: false })}`, download: appDownload });
  const pagePath = ((): PageNavProps['trail'] => {
    const last = (label: string) => [{ label }];
    const steps = ((): PageNavProps['trail'] => {
      switch (route.view) {
        case 'workspace': return [{ label: 'Others', onOpen: () => setRoute({ view: 'workspace', part: 'others' }) }, ...openFolders.map(({ id, name }) => ({ label: name, onOpen: () => setRoute({ view: 'workspace', part: 'others', folder: id }) }))];
        case 'my_work': return [{ label: 'My Work', onOpen: () => setRoute({ view: 'workspace' }) }, { label: { boards: 'Boards', tasks: 'Tasks', schedule: 'Schedule', meetings: 'Meetings' }[route.section], onOpen: () => setRoute({ view: 'my_work', section: route.section }) }];
        case 'projects_browser': {
          const sub = subsections.find((x) => x.id === route.folder);
          const sec = sections.find((x) => x.id === (sub?.sectionId ?? route.folder));
          return [{ label: 'Projects', onOpen: () => setRoute({ view: 'projects_browser' }) }, ...(sec ? [{ label: sec.name, onOpen: () => setRoute({ view: 'projects_browser', folder: sec.id }) }] : []), ...(sub ? [{ label: sub.name }] : [])];
        }
        case 'project': {
          const project = projects.find((x) => x.id === route.projectId);
          const all = { label: 'Projects', onOpen: () => setRoute({ view: 'projects_browser' }) };
          if (!project || project.lifecycle === 'trashed') return [all, { label: 'Not available' }];
          const open = (extra: { destination?: ProjectDestination; folder?: string }) => () => setRoute({ view: 'project', origin: 'projects', projectId: project.id, destination: 'work_space', dashboardOpen: false, ...extra });
          const tab = { label: projectTabLabel(route.destination), onOpen: onlyFolder ? undefined : open({ destination: projectTabOf(route.destination) }) };
          const part = route.destination === 'notes' ? [{ label: 'Notes', onOpen: open({ destination: 'notes' }) }] : route.destination === 'documents' ? last('Documents') : [];
          return [all, { label: project.name, onOpen: open({}) }, ...(route.dashboardOpen ? last('Dashboard') : [tab, ...part, ...(route.destination === 'work_space' ? (openFolders.length > 1 && openFolders[0]!.name === project.name ? openFolders.slice(1) : openFolders).map(({ id, name }) => ({ label: name, onOpen: open({ folder: id }) })) : []),
            ...(libraryHere ? [...openFolders.map(({ id, name }) => ({ label: name, onOpen: open({ destination: 'project_library', folder: id }) })), ...(onlyFolder ? last(onlyFolder.entry.displayName) : [])] : [])])];
        }
        case 'library': return [{ label: 'Library', onOpen: onlyFolder ? undefined : () => setRoute({ view: 'library' }) }, ...openFolders.map(({ id, name }) => ({ label: name, onOpen: () => setRoute({ view: 'library', folder: id }) })), ...(onlyFolder ? last(onlyFolder.entry.displayName) : [])];
        case 'chat': return last('Chat');
        case 'people': return [{ label: 'People', onOpen: () => setRoute({ view: 'people' }) }, ...last(route.list === 'teams' ? 'Teams' : route.list === 'manage' ? 'Manage Members' : 'Members')];
        case 'contacts': return [{ label: 'Contacts', onOpen: () => setRoute({ view: 'contacts' }) }, { label: route.list === 'companies' ? 'Companies' : 'People', onOpen: () => setRoute({ view: 'contacts', list: route.list }) }, ...(route.item ? last((route.list === 'companies' ? selectedCompanyDetails?.company.name : selectedPersonDetails?.person.name) ?? 'Contact') : [])];
        case 'org_settings': return [{ label: 'Organisation Settings', onOpen: () => setRoute({ view: 'org_settings', tab: 'general' }) }, ...last({ general: 'Studio details', branding: 'Branding', connections: 'Storage', billing: 'Subscription & Billing', management: 'Ownership' }[route.tab])];
        case 'profile': return [{ label: 'Settings', onOpen: () => setRoute({ view: 'profile', tab: 'preferences' }) }, ...last({ info: 'My Profile', security: 'Account & Security', preferences: 'General', notifications: 'Notifications', shortcuts: 'Keyboard shortcuts', trash: 'Trash' }[route.tab])];
        case 'notifications': return last('Notifications');
        case 'help': return [{ label: 'Help & Guides', onOpen: () => setRoute({ view: 'help' }) }];
        default: return [];
      }
    })();
    return steps;
  })();
  /** The place above, for a Back with nothing before it, and the folders of Others. */
  const parentStep = pagePath.slice(0, -1).reverse().find((step) => step.onOpen);
  goBack.current = () => {
    if (historyAt() > 0) { window.history.back(); return; }
    // Opened from a link or a new window: the place above, without a page in between that Back would return to.
    const leave = () => {
      const target = route.view === 'project' && !openFolders.length ? { view: 'projects_browser' as const } : null;
      if (target || !parentStep) { setRoute(target ?? { view: 'home' }, 'replace'); return; }
      replaceNext.current = true;
      parentStep.onOpen!();
    };
    if (leaveGuard.ask) leaveGuard.ask(leave); else leave();
  };
  goUp.current = (route.view === 'project' || route.view === 'workspace' || route.view === 'library') && (route.folder || libraryHere) && openFolders.length ? () => setRoute({ ...route, item: undefined, folder: openFolders.at(-2)?.id })
    : route.view === 'projects_browser' && route.folder ? () => setRoute({ view: 'projects_browser', folder: subsections.find((x) => x.id === route.folder)?.sectionId }) : undefined;
  /** An open Board fills the page. It has its own name and way back. */
  const boardOpen = route.view === 'my_work' && route.section === 'boards' && Boolean(activeVisualBoard);
  /** Others shows every folder down to the open one. Elsewhere its name is enough, and a Section stands in the heading. */
  const pageNav: PageNavProps = { onUp: goUp.current, trail: !openFolders.length ? [] : route.view === 'workspace' ? pagePath : pagePath.slice(-1) };
  /** Opens a folder of the files on screen. Null is the top. */
  const openFilesAt = (folder: string | null) => {
    if (route.view === 'workspace') setRoute({ view: 'workspace', part: 'others', folder: folder ?? undefined });
    else if (route.view === 'project' || route.view === 'library') setRoute({ ...route, item: undefined, folder: folder ?? undefined });
  };
  const sayProblem = (cause: unknown) => showToast(cause instanceof Error ? cause.message : 'That did not work. Try again.');
  /** A colleague added this folder on another computer. The person says where the same folder is here. */
  const chooseHere = (place: FilesOnScreen, connectionId: string, singleFile = false) => {
    if (!desktopBridge) return;
    const picking = singleFile
      ? desktopBridge.selectSourceFiles(place.id).then((picked) => ({ ...picked.tickets[0]!, cancelled: picked.cancelled }))
      : desktopBridge.selectSourceFolder(place.id);
    void picking.then((picked) => { if (!picked.cancelled) setFolderToMap({ place, connectionId, selectionToken: picked.selectionToken, path: picked.resolvedPath ?? picked.label }); }, sayProblem);
  };
  /** True when the file can be reached here. Otherwise it says why, and offers what helps. */
  const isHere = (entry: { inclusionId: string; displayName: string; connectionId: string; relativePath: string; isDirectory: boolean; elsewhere?: boolean }, place: FilesOnScreen) => {
    if (!desktopBridge) { showToast('Files open in the desktop app.'); return false; }
    if (!entry.elsewhere) return true;
    showToast(`${entry.displayName} is on another computer.`, undefined, { label: 'Find it on this one', run: () => chooseHere(place, entry.connectionId, !entry.isDirectory && !entry.relativePath) });
    return false;
  };
  /** What a person can do with the files of a section. Documents and both Libraries share it, and Workspace and Project Work Space use its parts. */
  const fileActions = (place: FilesOnScreen, connections: SectionConnection[]) => {
    const reload = () => refreshSection(place);
    const nameOfSource = (connectionId: string) => connections.find((c) => c.connectionId === connectionId)?.displayName ?? 'The folder';
    const run = async (action: Omit<Parameters<NonNullable<typeof desktopBridge>['prepareFileAction']>[0], 'sourceContextId'>) => {
      if (!desktopBridge) throw new Error('Files change in the desktop app.');
      return runFileAction(desktopBridge, { ...action, sourceContextId: place.id });
    };
    const localId = (inclusionId: string) => (desktopBridge ? localFileIds.current.get(inclusionId) : undefined);
    const add = async (tickets: Array<{ selectionToken: string; label: string }>) => {
      let known = 0;
      const failed = await eachFile(tickets.map((ticket) => ({ ...ticket, displayName: ticket.label })), async (ticket) => {
        const made = await desktopBridge!.connectSource({ selectionToken: ticket.selectionToken, contextId: place.id, sectionScope: place.scope, scopeOwnership: place.scope === 'personal_workspace' ? 'personal' : 'organisation' });
        if (!made.already) return;
        known += 1;
        // Taken out before, perhaps in a browser. Adding it again brings it back.
        if (!isOffline) await onServerToo(webApiClient.restoreSourceInclusion(made.inclusionId)).catch(() => undefined);
      });
      const added = tickets.length - failed.length - known;
      if (failed.length) sayProblem(new Error(failed.map((f) => `${f.name}: ${f.reason}`).join(' ')));
      else showToast(added ? `${tickets.length === 1 ? tickets[0]!.label : `${added} files`} added${known ? `, ${known} already here` : ''}. Nothing was copied or moved.` : 'Already here');
      await reload();
    };
    return {
      run,
      onAddFiles: async () => {
        if (!desktopBridge) return showToast('A browser cannot reach your files. Add them in the desktop app.');
        const picked = await desktopBridge.selectSourceFiles(place.id);
        if (!picked.cancelled) await add(picked.tickets).catch(sayProblem);
      },
      onAddFolder: async () => {
        if (!desktopBridge) return showToast('A browser cannot reach your folders. Add them in the desktop app.');
        const picked = await desktopBridge.selectSourceFolder(place.id);
        if (!picked.cancelled) await add([picked]).catch(sayProblem);
      },
      onNewFolder: async ({ destinationConnectionId, parentIdentityId, folderName }: { destinationConnectionId: string; parentIdentityId?: string; folderName: string }) => {
        await run({ operation: 'create_folder', sourceIdentityId: parentIdentityId ?? crypto.randomUUID(), destinationConnectionId, targetName: folderName, collisionPolicy: 'keep_both' });
        await reload();
      },
      onOpenFile: async (entry: LibraryEntry | ProjectDocumentEntry) => {
        if (isHere(entry, place)) await openOnComputer(desktopBridge!, { sourceIdentityId: entry.physicalIdentityId, contextId: place.id }).catch(sayProblem);
      },
      onRenameEntry: async ({ entry, targetName, collisionPolicy, confirmReplace }: { entry: LibraryEntry | ProjectDocumentEntry; targetName: string; collisionPolicy: 'keep_both' | 'skip' | 'replace'; confirmReplace?: boolean }) => {
        await run({ operation: 'rename', sourceIdentityId: entry.physicalIdentityId, destinationConnectionId: entry.connectionId, targetName, collisionPolicy, confirmReplace });
        await reload();
      },
      onMoveOrCopyEntry: async ({ operation, entry, destinationConnectionId, destinationFolderId, targetName, collisionPolicy, confirmReplace, crossProviderApproved }: {
        operation: 'move' | 'copy'; entry: LibraryEntry | ProjectDocumentEntry; destinationConnectionId: string; destinationFolderId?: string; targetName: string;
        collisionPolicy: 'keep_both' | 'skip' | 'replace'; confirmReplace?: boolean; crossProviderApproved?: boolean;
      }) => {
        await run({ operation, sourceIdentityId: entry.physicalIdentityId, destinationConnectionId, destinationFolderIdentityId: destinationFolderId === destinationConnectionId ? undefined : destinationFolderId, targetName, collisionPolicy, confirmReplace, crossProviderApproved });
        await reload();
      },
      onDeleteFromStorage: async (entry: LibraryEntry | ProjectDocumentEntry) => {
        await run({ operation: 'delete_from_storage', sourceIdentityId: entry.physicalIdentityId, destinationConnectionId: entry.connectionId, targetName: entry.displayName, collisionPolicy: 'keep_both', confirmDeleteFromStorage: true });
        await reload();
      },
      // The desktop app tells the server itself, also when it was offline. What only a colleague's computer holds is changed on the server.
      onRemoveInclusion: async (inclusionId: string) => {
        const id = localId(inclusionId);
        if (id) await desktopBridge!.removeInclusion({ inclusionId: id, contextId: place.id });
        else await webApiClient.removeSourceInclusion(inclusionId);
        await reload();
      },
      onRestoreInclusion: async (item: string | { inclusionId: string }) => {
        const inclusionId = typeof item === 'string' ? item : item.inclusionId, id = localId(inclusionId);
        const { restored } = id ? await desktopBridge!.restoreInclusion({ inclusionId: id, contextId: place.id }) : await webApiClient.restoreSourceInclusion(inclusionId);
        // The person may be on another page by now.
        if (openSectionRef.current) await refreshSection(openSectionRef.current);
        if (!restored) throw new Error('This item cannot be brought back. Add it again.');
      },
      onSetVisibility: async (inclusionId: string, hiddenFromSection: boolean) => {
        const id = localId(inclusionId);
        if (!id || !isOffline) await onServerToo(webApiClient.setInclusionVisibility(inclusionId, hiddenFromSection));
        if (id) await desktopBridge!.setSourceVisibility({ inclusionId: id, contextId: place.id, hiddenFromSection });
        await reload();
      },
      /** Description, Stage, Progress and number. A computer without a connection keeps them and sends them later. */
      saveDetails: async (entry: { inclusionId: string; rowRevision: number; fieldRevisions: Record<string, number> }, patch: DetailPatch) => {
        const id = localId(entry.inclusionId);
        const saved = isOffline && id ? null : await onServerToo(webApiClient.updateInclusionMetadata(entry.inclusionId, { ...patch, expectedRevision: entry.rowRevision, baseFieldRevisions: entry.fieldRevisions }));
        if (id) await desktopBridge!.updateSourceMetadata({ inclusionId: id, contextId: place.id, ...patch, serverFieldRevisions: saved?.fieldRevisions });
      },
      onDisconnectSource: async (connectionId: string) => {
        const here = desktopBridge && connections.some((c) => c.connectionId === connectionId && !c.elsewhere);
        await (here ? desktopBridge!.disconnectSource({ connectionId, confirmDisconnect: true }) : webApiClient.disconnectSourceConnection(connectionId))
          .then(() => showToast(`“${nameOfSource(connectionId)}” is disconnected. Its files stay in your storage, and its details are kept.`), sayProblem);
        await reload();
      },
      /** Back to the folder it had. It is chosen again only when it is no longer there. */
      onReconnectSource: async (connectionId: string) => {
        const conn = connections.find((c) => c.connectionId === connectionId);
        const name = nameOfSource(connectionId);
        try {
          if (desktopBridge && conn && !conn.elsewhere && !conn.offOnlyOnServer) {
            if (!(await desktopBridge.reconnectSource({ connectionId })).reconnected) {
              showToast(`“${name}” is not where it was. Choose where it is now.`);
              const picked = await desktopBridge.selectSourceFolder(place.id);
              if (picked.cancelled) return;
              await desktopBridge.reconnectSource({ connectionId, selectionToken: picked.selectionToken });
            }
          } else await webApiClient.reconnectSourceConnection(conn?.serverConnectionId ?? connectionId);
          showToast(`“${name}” is connected again, with its details.`);
        } catch (cause) { sayProblem(cause); }
        await reload();
      },
      onForgetSource: async (connectionId: string) => {
        const conn = connections.find((c) => c.connectionId === connectionId);
        const name = nameOfSource(connectionId);
        // Disconnected in a browser: this computer has to follow before it can forget.
        if (desktopBridge && conn?.offOnlyOnServer) await desktopBridge.disconnectSource({ connectionId, confirmDisconnect: true }).catch(() => undefined);
        await (desktopBridge && conn && !conn.elsewhere ? desktopBridge.forgetSource({ connectionId }) : webApiClient.forgetSourceConnection(conn?.serverConnectionId ?? connectionId))
          .then(() => showToast(`The details of “${name}” are deleted. The files stay in your storage.`), sayProblem);
        await reload();
      },
      onLocateSource: async (sourceIdentityId: string, confirmUseAsReplacement: boolean) => {
        const picked = await desktopBridge?.selectSourceFiles(place.id);
        if (!picked || picked.cancelled || !picked.tickets[0]) return;
        const { resolved } = await desktopBridge!.locateSource({ sourceIdentityId, selectionToken: picked.tickets[0].selectionToken, confirmUseAsReplacement });
        if (!resolved) showToast('That is a different file, so nothing was changed.');
        await reload();
      },
      onSetClipboard: async (intent: 'cut' | 'copy', entry: LibraryEntry | ProjectDocumentEntry) => {
        await desktopBridge?.setFileClipboard({ intent, sourceIdentityId: entry.physicalIdentityId, sourceConnectionId: entry.connectionId, sourceContextId: place.id }).catch(sayProblem);
      },
      onClearClipboard: async () => { await desktopBridge?.clearFileClipboard(); }
    };
  };

  const noteAttachmentActions = (projectId: string): NoteAttachmentActions => {
    const lists: FilesOnScreen[] = [{ id: projectId, scope: 'work_space' }, { id: projectId, scope: 'project_documents' }, { id: projectId, scope: 'project_library' }, ...(orgId ? [{ id: orgId, scope: 'organisation_library' as const }] : [])];
    const TITLES: Record<FileScope, string> = { work_space: 'Files', project_documents: 'Documents', project_library: 'Library', organisation_library: 'Library', personal_workspace: 'My Work' };
    const readAll = () => Promise.all(lists.map((place) => readSection(place.scope, place.id, false).then((read) => ({ place, ...read }))));
    const attach = async (noteId: string, inclusionId: string, copied = false) => {
      // The desktop app saves a Note on the computer first. The server needs it before anything can point from it.
      if (desktopBridge) await desktopBridge.syncNow().catch(() => undefined);
      const { attachments } = await webApiClient.attachFileToNote(projectId, noteId, { inclusionId, copied });
      setOverviewAttachmentsByNote((prev) => ({ ...prev, [noteId]: attachments }));
    };
    const here = desktopBridge;
    /** The server must know a new file before a Note can point to it. */
    const attachNew = async (noteId: string, inclusionId: string, copied: boolean) => {
      await here!.shareSources();
      await attach(noteId, inclusionId, copied).catch((cause: unknown) => {
        throw new Error(copied ? 'The copy is saved in the Project, but it is not attached yet. Attach it with “File of this Project”.' : cause instanceof Error ? cause.message : 'It could not be attached. Try again.');
      });
    };
    return {
      loadFiles: async () => {
        const seen = new Set<string>();
        return (await readAll()).flatMap(({ place, files }) => files.filter((file) => !file.isDirectory && !seen.has(file.inclusionId) && Boolean(seen.add(file.inclusionId)))
          .map((file) => ({ inclusionId: file.inclusionId, displayName: file.displayName, where: [TITLES[place.scope], file.connectionDisplayName, file.parentRelativePath].filter(Boolean).join(' / ') })))
          .sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { numeric: true }));
      },
      attach: (noteId, files) => eachFile(files, (file) => attach(noteId, file.inclusionId)),
      remove: async (noteId, attachmentId) => {
        await webApiClient.removeNoteAttachment(projectId, noteId, attachmentId);
        setOverviewAttachmentsByNote((prev) => ({ ...prev, [noteId]: (prev[noteId] ?? []).filter((a) => a.id !== attachmentId) }));
      },
      open: async (file) => {
        if (!here) { showToast('Files open in the desktop app.'); return; }
        const scope = (file.fileScope ?? 'note_attachment') as FileScope | 'note_attachment';
        const contextId = scope === 'organisation_library' ? orgId! : projectId;
        const { files } = mergeSectionFiles({
          entries: (await listAllSourceEntries(here, { contextId, sectionScope: scope, includeHidden: true })).entries, connections: (await here.listSourceConnections({ contextId, sectionScope: scope })).connections,
          server: null, includeHidden: true, pinnedIds: new Set()
        });
        const found = files.find((one) => one.inclusionId === file.fileInclusionId);
        if (found) await openOnComputer(here, { sourceIdentityId: found.sourceIdentityId, contextId }).catch(sayProblem);
        else showToast(file.fileInclusionId ? `${file.displayName} is on another computer.` : `${file.displayName} is no longer in a folder of this Project.`);
      },
      ...(here ? {
        onThisComputer: {
          pick: async () => {
            const picked = await here.selectSourceFiles(projectId);
            return picked.cancelled ? null : picked.tickets.map((ticket) => ({ selectionToken: ticket.selectionToken, displayName: ticket.label }));
          },
          link: (noteId, files) => eachFile(files, async (file) => {
            const { inclusionId } = await here.connectSource({ selectionToken: file.selectionToken, contextId: projectId, sectionScope: 'note_attachment', scopeOwnership: 'organisation' });
            await attachNew(noteId, inclusionId, false);
          }),
          loadPlaces: async () => {
            const read = (await readAll()).filter(({ place }) => place.scope !== 'organisation_library');
            const last = overviewAttachDefaultByProj[projectId];
            const known = last && read.flatMap(({ connections }) => connections).find((c) => c.serverConnectionId === last.connectionId && !c.elsewhere);
            return { places: read.flatMap(({ files, connections }) => folderPlaces(files, connections, (file) => file.sourceIdentityId)), last: known ? { connectionId: known.connectionId, path: last.destinationRelativePath } : null };
          },
          newFolder: async (parent, name) => {
            await runFileAction(here, { operation: 'create_folder', sourceIdentityId: parent.identityId ?? crypto.randomUUID(), sourceContextId: projectId, destinationConnectionId: parent.connectionId, targetName: name, collisionPolicy: 'keep_both' });
          },
          saveCopies: async (noteId, files, place, options) => {
            const failed = await eachFile(files, async (file) => {
              const source = await here.connectSource({ selectionToken: file.selectionToken, contextId: projectId, sectionScope: 'note_attachment', scopeOwnership: 'organisation', temporary: true });
              try {
                const { entries } = await listAllSourceEntries(here, { contextId: projectId, sectionScope: 'note_attachment', includeHidden: true });
                const original = entries.find((entry) => entry.connectionId === source.connectionId);
                if (!original) throw new Error('This file can no longer be read.');
                const made = await runFileAction(here, { operation: 'copy', sourceIdentityId: original.sourceIdentityId, sourceContextId: projectId, destinationConnectionId: place.connectionId,
                  destinationFolderIdentityId: place.identityId === place.connectionId ? undefined : place.identityId, targetName: file.displayName, ...options, crossProviderApproved: true });
                if (!made.destinationInclusionId) throw new Error('The copy is saved, but it could not be found again. Attach it with “File of this Project”.');
                await attachNew(noteId, made.destinationInclusionId, true);
              } finally {
                if (!source.already) await here.disconnectSource({ connectionId: source.connectionId, confirmDisconnect: true }).catch(() => undefined);
              }
            });
            if (failed.length < files.length) {
              const { connections } = await here.listSourceConnections({ contextId: projectId, sectionScope: 'work_space' });
              const serverId = connections.find((c) => c.connectionId === place.connectionId)?.serverConnectionId;
              // Only a convenience: the next time this folder is chosen already.
              if (serverId) void webApiClient.setNoteAttachmentDefault(projectId, { connectionId: serverId, destinationRelativePath: place.path }).then((next) => setOverviewAttachDefaultByProj((prev) => ({ ...prev, [projectId]: next })), () => undefined);
            }
            return failed;
          }
        }
      } : {})
    };
  };
  /** The Projects a person can choose from, with the reason where nothing can be added. */
  const projectChoices = (keep: (p: { id: string }) => boolean = () => true) => projects.filter((p) => (p.lifecycle ?? 'active') !== 'trashed' && keep(p)).map((p) => ({
            id: p.id, name: p.name, thumbnailUrl: p.thumbnailUrl, pinned: pinnedProjectIds.has(p.id), recent: recentProjectIds.slice(0, 5).includes(p.id),
            place: [sections.find((x) => x.id === p.sectionId)?.name, subsections.find((x) => x.id === p.subsectionId)?.name].filter(Boolean).join(' / '),
            reason: p.lifecycle === 'archived' ? 'Archived. Nothing can be added.' : p.effectiveAccess === 'view' ? 'You do not have permission to add files here.' : p.syncState && p.syncState !== 'server_accepted' && !desktopBridge ? 'Not sent yet.' : undefined
          }));
  /** Libraries also have descriptions, and copies that go to a folder of a Project. */
  const libraryActions = (place: { id: string; scope: 'organisation_library' | 'project_library' }, connections: SectionConnection[]) => {
    const actions = fileActions(place, connections);
    return {
      ...actions,
      onSaveDescription: async ({ entry, description }: { entry: LibraryEntry; description: string }) => {
        await actions.saveDetails({ inclusionId: entry.inclusionId, rowRevision: entry.descriptionRowRevision, fieldRevisions: (entry as unknown as SectionFile).fieldRevisions }, { description })
          // Saved or not, the list shows what is there now.
          .finally(() => refreshSection(place));
      },
      onCopyToProject: (entries: LibraryEntry[]) => {
        if (entries.every((entry) => isHere(entry, place))) setCopyingFromLibrary({ entries, destination: 'work_space', from: place });
      },
      onReadFile: desktopBridge ? (entry: LibraryEntry) => readPreview(desktopBridge, { sourceIdentityId: entry.physicalIdentityId, contextId: place.id }) : undefined,
      onOpenFolder: openFilesAt,
      desktopApp: desktopBridge ? undefined : { link: `creativeworkos://open${pathOfRoute(route)}`, download: appDownload }
    };
  };
  /** Real copies of Library files in a folder of a Project. A description goes along into a Project Library, and is its own from then on. */
  const copyFromLibrary = async (entries: LibraryEntry[], projectId: string, place: FilePlace, options: TransferOptions): Promise<AddProblem[]> => {
    const { destination, from } = copyingFromLibrary!;
    const failed = await eachFile(entries, async (entry) => {
      const made = await fileActions(from, []).run({ operation: 'copy', sourceIdentityId: entry.physicalIdentityId, destinationConnectionId: place.connectionId, destinationFolderIdentityId: place.identityId === place.connectionId ? undefined : place.identityId, targetName: entry.displayName, ...options, crossProviderApproved: true });
      if (!entry.description || destination !== 'project_library' || !made.destinationInclusionId) return;
      await desktopBridge!.updateSourceMetadata({ inclusionId: made.destinationInclusionId, contextId: projectId, description: entry.description });
    });
    const project = projects.find((p) => p.id === projectId)?.name ?? 'Project';
    if (failed.length < entries.length) showToast(`Copied to ${project} / ${place.name}. The Library file is unchanged.`, undefined, { label: 'Open Project', run: () => setRoute({ view: 'project', origin: 'projects', projectId, destination, dashboardOpen: false }) });
    return failed.map((one) => ({ ...one, project }));
  };

  /** The system's folder dialog, on this computer or inside one connected storage. False when the person cancels it. */
  const addPickedFolder = async (files: FilesPlace, locationId?: string) => {
    if (!desktopBridge) return false;
    const picked = await desktopBridge.selectSourceFolder(files.id, locationId);
    if (picked.cancelled) return false;
    const made = await desktopBridge.connectSource({ selectionToken: picked.selectionToken, contextId: files.id, sectionScope: files.scope, scopeOwnership: files.projectId ? 'organisation' : 'personal' });
    showToast(made.already ? `${picked.label} is already here` : `${picked.label} is connected. Nothing was copied or moved.`);
    await refreshProjectWorkSpace(files.id);
    return true;
  };
  /**
   * Add to Projects, from either side. Each file and each Project is checked again where it is registered, so one refusal
   * never stops the rest. Resolves with what did not arrive.
   */
  const addToProjects = async (items: WorkSpaceEntryItem[], projectIds: string[], sourceId: string, quiet = false): Promise<AddProblem[]> => {
    const problems: AddProblem[] = [];
    const added: Array<{ connectionId: string; projectId: string }> = [];
    /** The first of them in the Project, to be marked when it opens. A folder in the desktop app answers to its connection. */
    let mark: string | undefined;
    let already = 0;
    for (const projectId of projectIds) {
      const project = projects.find((p) => p.id === projectId)?.name ?? 'Project';
      for (const item of items) {
        try {
          const made = desktopBridge ? await desktopBridge.addToProject({ inclusionId: localFileIds.current.get(item.inclusionId) ?? item.inclusionId, contextId: sourceId, projectId }) : await webApiClient.addSourceToProject(item.inclusionId, projectId);
          mark ??= desktopBridge && item.isDirectory ? made.connectionId : made.inclusionId;
          if (made.status === 'already') already += 1; else added.push({ connectionId: made.connectionId, projectId });
        } catch (cause) {
          problems.push({ name: item.displayName, project, reason: cause instanceof Error ? cause.message : 'Not completed.' });
        }
      }
    }
    const openId = openFilesId.current;
    if (openId && projectIds.includes(openId)) await refreshProjectWorkSpace(openId);
    if (quiet) return problems;
    const [first] = projectIds;
    const where = projectIds.length === 1 ? projects.find((p) => p.id === first)?.name ?? 'the Project' : `${projectIds.length} Projects`;
    const undo = added.length ? async () => {
      // Only the new entries go. The original file and its place in Workspace were never touched.
      const left = await eachFile(added.map((one) => ({ ...one, displayName: '' })), (one) => (desktopBridge ? desktopBridge.disconnectSource({ connectionId: one.connectionId, confirmDisconnect: true }) : webApiClient.disconnectSourceConnection(one.connectionId)));
      if (openFilesId.current) await refreshProjectWorkSpace(openFilesId.current);
      showToast(left.length ? 'Some items could not be taken back. Remove them in the Project.' : 'Taken back. The original files were not changed.');
    } : undefined;
    const open = projectIds.length === 1 && openId !== first ? { label: 'Open Project', run: () => setRoute({ view: 'project', origin: 'projects', projectId: first!, destination: 'work_space', dashboardOpen: false, item: mark }) } : undefined;
    if (added.length) showToast(`${added.length === 1 ? (items[0]!.isDirectory ? 'Folder' : 'File') : `${added.length} items`} added to ${where}.${already ? ` ${already} already there.` : ''}`, undo, open);
    else if (already && !problems.length) showToast(already === 1 ? 'Already added to this Project.' : `All ${already} are already there.`, undefined, open);
    return problems;
  };
  const copyToProject = async (items: WorkSpaceEntryItem[], projectId: string, place: FilePlace, options: TransferOptions, sourceId: string): Promise<AddProblem[]> => {
    const project = projects.find((p) => p.id === projectId)?.name ?? 'Project';
    const failed = await eachFile(items, async (item) => {
      const kinds = desktopBridge!;
      await runFileAction(kinds, { operation: 'copy', sourceIdentityId: item.sourceIdentityId, sourceContextId: sourceId, destinationConnectionId: place.connectionId, destinationFolderIdentityId: place.identityId === place.connectionId ? undefined : place.identityId, targetName: item.displayName, ...options, crossProviderApproved: true });
    });
    if (failed.length < items.length) showToast(`${items.length - failed.length === 1 ? '1 copy' : `${items.length - failed.length} copies`} made in ${project} / ${place.name}`, undefined, { label: 'Open Project', run: () => setRoute({ view: 'project', origin: 'projects', projectId, destination: 'work_space', dashboardOpen: false }) });
    return failed.map((one) => ({ ...one, project }));
  };

  /** The desktop app also lists files the server has not heard of yet. Everything else that fails is a real failure. */
  const onServerToo = <T,>(request: Promise<T>): Promise<T | null> => request.catch((err: unknown) => {
    if (desktopBridge && err instanceof ApiClientError && err.statusCode === 404) return null;
    throw err;
  });

  /** One Explorer for a Project's files and for the person's own files outside Projects. */
  const renderFiles = (files: FilesPlace, page?: React.ComponentProps<typeof WorkSpaceView>['page']) => {
    const actions = fileActions(files, workSpaceConnections);
    return (
              <WorkSpaceView
                key={files.id}
                page={page}
                onConvertToProject={files.projectId ? undefined : setConverting}
                area={files.projectId ? 'project' : 'workspace'}
                projectId={files.id}
                projectName={files.name}
                effectiveAccess={files.access}
                orgLifecycle={orgLifecycle}
                projectLifecycle={files.lifecycle}
                isOffline={isOffline}
                hasDesktopCompanion={Boolean(desktopBridge)}
                folderElsewhere={desktopBridge && folderElsewhere && files.projectId ? {
                  name: folderElsewhere.name, onChoose: () => chooseHere(files, folderElsewhere.connectionId)
                } : null}
                entries={workSpaceEntries}
                connections={workSpaceConnections}
                folderId={'folder' in route ? route.folder ?? null : null}
                onOpenFolder={(folder) => openFilesAt(folder)}
                notLoadedOffline={notLoadedOffline && isOffline && !desktopBridge}
                onReload={() => void readFoldersAgain(files.id, files.scope).then(() => refreshProjectWorkSpace(files.id))}
                onAddToProjects={(items) => setAddingToProjects(items)}
                onAddFromWorkspace={files.projectId ? () => setAddingFromWorkspace({ projectId: files.projectId!, name: files.name }) : undefined}
                onAddFromStorage={desktopBridge ? () => setAddingFromStorage(files) : undefined}
                onReadFile={desktopBridge ? (entry) => readPreview(desktopBridge, { sourceIdentityId: entry.sourceIdentityId, contextId: files.id }) : undefined}
                onCopyLink={(entry) => {
                  copyLink(pathOfRoute({ ...(files.projectId ? { view: 'project' as const, projectId: files.projectId, destination: 'work_space' as const, dashboardOpen: false } : { view: 'workspace' as const, part: 'others' as const }), ...(entry.isDirectory ? { folder: entry.inclusionId } : { item: entry.inclusionId }) }));
                }}
                onAddToBoard={(entry) => setBoardRecord({ targetKind: 'source_inclusion', targetId: entry.inclusionId, label: entry.displayName, projectId: files.projectId })}
                approvedStages={workSpaceApprovedStages}
                preferences={files.projectId
                  ? workSpacePreferences
                  : page?.projects
                    ? { ...WORKSPACE_FILE_VIEW, ...workSpacePreferences.myWorkOthersView }
                    : { ...WORKSPACE_FILE_VIEW, ...workSpacePreferences.workspaceView }}
                temporaryDashboardFilter={files.projectId ? temporaryDashboardFilter : null}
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
                    void refreshProjectWorkSpace(files.id);
                    return updated.stages;
                  }
                } : undefined}
                onUpdatePreferences={(next) => handleUpdateWorkSpacePreferences(
                  files.projectId
                    ? { ...workSpacePreferences, ...next }
                    : page?.projects
                      ? { ...workSpacePreferences, myWorkOthersView: next }
                      : { ...workSpacePreferences, workspaceView: next }
                )}
                onClearDashboardFilter={() => setTemporaryDashboardFilter(null)}
                onToggleIncludeHidden={(next) => {
                  setWorkSpaceIncludeHidden(next);
                  void refreshProjectWorkSpace(files.id, next);
                }}
                onAddFiles={actions.onAddFiles}
                onAddFolder={() => addPickedFolder(files).then(() => undefined, sayProblem)}
                storageOverview={storageOverview}
                onManageStorage={() => setRoute({ view: 'org_settings', tab: 'connections' })}
                othersSections={files.projectId ? undefined : (workSpacePreferences.othersSections ?? [])}
                othersSectionAssignments={files.projectId ? undefined : (workSpacePreferences.othersSectionAssignments ?? {})}
                onUpdateOthersSections={files.projectId ? undefined : (next) => {
                  handleUpdateWorkSpacePreferences({
                    ...workSpacePreferences,
                    othersSections: next.sections,
                    othersSectionAssignments: next.assignments
                  });
                }}
                onBrowseAdd={desktopBridge ? async ({ storageId, kind }) => {
                  if (storageId !== 'local_disk') {
                    const conn = storageOverview?.connections.find((c) => c.locationId === storageId);
                    if (conn?.account) {
                      setAddingFromStorage(files);
                      return null;
                    }
                  }
                  if (kind === 'folder') {
                    const ticket = await desktopBridge.selectSourceFolder(files.id, storageId === 'local_disk' ? undefined : storageId);
                    if (ticket.cancelled) return null;
                    return {
                      locationLabel: ticket.label || 'Selected folder',
                      count: 1,
                      commit: async () => {
                        const result = await desktopBridge.connectSource({
                          selectionToken: ticket.selectionToken,
                          contextId: files.id,
                          sectionScope: files.scope,
                          scopeOwnership: files.projectId ? 'organisation' : 'personal'
                        });
                        if (result.already) showToast('That folder is already connected here.');
                        else showToast('Folder added. Your files stay in their original storage.');
                        await refreshProjectWorkSpace(files.id);
                      }
                    };
                  }
                  const picked = await desktopBridge.selectSourceFiles(files.id);
                  if (picked.cancelled || !picked.tickets.length) return null;
                  const count = picked.tickets.length;
                  const label = count === 1
                    ? (picked.tickets[0]!.label || 'Selected file')
                    : `${picked.tickets[0]!.label || 'Selected files'} (+${count - 1} more)`;
                  return {
                    locationLabel: label,
                    count,
                    commit: async () => {
                      for (const ticket of picked.tickets) {
                        await desktopBridge.connectSource({
                          selectionToken: ticket.selectionToken,
                          contextId: files.id,
                          sectionScope: files.scope,
                          scopeOwnership: files.projectId ? 'organisation' : 'personal'
                        });
                      }
                      showToast(count === 1 ? '1 file added. Your file stays in its original storage.' : `${count} files added. Your files stay in their original storage.`);
                      await refreshProjectWorkSpace(files.id);
                    }
                  };
                } : async () => {
                  const pickedFiles = await new Promise<File[]>((resolve) => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.multiple = true;
                    input.onchange = () => resolve(Array.from(input.files ?? []));
                    input.oncancel = () => resolve([]);
                    input.click();
                  });
                  if (!pickedFiles.length) return null;
                  const count = pickedFiles.length;
                  const label = count === 1
                    ? pickedFiles[0]!.name
                    : `${pickedFiles[0]!.name} (+${count - 1} more)`;
                  return {
                    locationLabel: label,
                    count,
                    commit: async () => {
                      const postJson = <T,>(url: string, body: Record<string, unknown>): Promise<T> =>
                        apiFetch<T>(url, { method: 'POST', body: JSON.stringify(body) });
                      const { connectionId } = await postJson<{ connectionId: string }>('/v1/sources', {
                        providerKind: 'local_fs',
                        displayName: count === 1 ? pickedFiles[0]!.name : 'Local Files',
                        providerAccountRef: `browser:${files.id}`,
                        deviceId: crypto.randomUUID(),
                        scopeOwnership: files.projectId ? 'organisation' : 'personal'
                      });
                      const rootIdentity = await postJson<{ physicalIdentityId: string }>('/v1/sources/identities', {
                        providerKind: 'local_fs',
                        osDeviceId: 'browser',
                        osInode: crypto.randomUUID(),
                        lastVerifiedName: count === 1 ? pickedFiles[0]!.name : 'Local Files',
                        isDirectory: true
                      });
                      await postJson('/v1/sources/inclusions', {
                        connectionId,
                        ...(files.projectId ? { projectId: files.projectId } : {}),
                        sectionScope: files.scope,
                        physicalIdentityId: rootIdentity.physicalIdentityId,
                        isFolderRoot: true,
                        isDirectory: true,
                        relativePath: '',
                        parentRelativePath: ''
                      });
                      for (const f of pickedFiles) {
                        const idRes = await postJson<{ physicalIdentityId: string }>('/v1/sources/identities', {
                          providerKind: 'local_fs',
                          osDeviceId: 'browser',
                          osInode: crypto.randomUUID(),
                          lastVerifiedName: f.name,
                          isDirectory: false,
                          sizeBytes: f.size
                        });
                        await postJson('/v1/sources/inclusions', {
                          connectionId,
                          ...(files.projectId ? { projectId: files.projectId } : {}),
                          sectionScope: files.scope,
                          physicalIdentityId: idRes.physicalIdentityId,
                          isFolderRoot: false,
                          isDirectory: false,
                          relativePath: f.name,
                          parentRelativePath: ''
                        });
                      }
                      showToast(count === 1 ? '1 file added to your workspace.' : `${count} files added to your workspace.`);
                      await refreshProjectWorkSpace(files.id);
                    }
                  };
                }}
                onCreateFolder={async ({
                  folderName,
                  destinationConnectionId,
                  parentFolderIdentityId,
                  pickNewRootPath
                }) => {
                  if (!desktopBridge) throw new Error('Folders are made in the desktop app.');
                  let targetConnId = destinationConnectionId;
                  if (pickNewRootPath || !targetConnId) {
                    const ticket = await desktopBridge.selectSourceFolder(files.id);
                    if (ticket.cancelled) return;
                    targetConnId = (await desktopBridge.connectSource({ selectionToken: ticket.selectionToken, contextId: files.id, sectionScope: files.scope, scopeOwnership: files.projectId ? 'organisation' : 'personal' })).connectionId;
                  }
                  await runFileAction(desktopBridge, {
                    operation: 'create_folder', sourceIdentityId: parentFolderIdentityId ?? crypto.randomUUID(), destinationConnectionId: targetConnId, targetName: folderName, collisionPolicy: 'keep_both'
                  });
                  await refreshProjectWorkSpace(files.id);
                }}
                onOpenFile={(entry) => actions.onOpenFile({ ...entry, physicalIdentityId: entry.sourceIdentityId } as unknown as LibraryEntry)}
                onShowInFolder={async (entry) => {
                  if (isHere(entry, files)) await desktopBridge!.showInFolder({ sourceIdentityId: entry.sourceIdentityId, contextId: files.id }).catch(sayProblem);
                }}
                onRenameEntry={async (entry, nextName) => {
                  if (!desktopBridge) throw new Error('Files get a new name in the desktop app.');
                  await runFileAction(desktopBridge, {
                    operation: 'rename', sourceIdentityId: entry.sourceIdentityId, sourceContextId: files.id, destinationConnectionId: entry.connectionId, targetName: nextName, collisionPolicy: 'keep_both'
                  });
                  await refreshProjectWorkSpace(files.id);
                }}
                onDeleteFromStorage={async (entry) => {
                  if (!desktopBridge) {
                    setWorkSpaceActionError(
                      'Files are deleted from storage in the desktop app.'
                    );
                    return;
                  }
                  try {
                    await runFileAction(desktopBridge, {
                      operation: 'delete_from_storage',
                      sourceIdentityId: entry.sourceIdentityId,
                      sourceContextId: files.id,
                      destinationConnectionId: entry.connectionId,
                      targetName: entry.displayName,
                      collisionPolicy: 'keep_both',
                      confirmDeleteFromStorage: true
                    });
                    showToast(`“${entry.displayName}” is deleted from your storage.`);
                    await refreshProjectWorkSpace(files.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'It could not be deleted. Try again.');
                  }
                }}
                onSetClipboard={async (intent, entry) => {
                  if (desktopBridge) {
                    await desktopBridge
                      .setFileClipboard({
                        intent,
                        sourceIdentityId: entry.sourceIdentityId,
                        sourceConnectionId: entry.connectionId,
                        sourceContextId: files.id
                      })
                      .catch((err) =>
                        setWorkSpaceActionError(err instanceof Error ? err.message : 'It could not be copied. Try again.')
                      );
                  }
                  setWorkSpaceClipboard({
                    intent,
                    sourceIdentityId: entry.sourceIdentityId,
                    connectionId: entry.connectionId,
                    displayName: entry.displayName
                  });
                }}
                onTransferFile={async (operation, file, place, options) => {
                  if (!desktopBridge) throw new Error('Files move and copy in the desktop app.');
                  await runFileAction(desktopBridge, {
                    operation,
                    sourceIdentityId: file.sourceIdentityId,
                    sourceContextId: files.id,
                    destinationConnectionId: place.connectionId,
                    destinationFolderIdentityId: place.identityId,
                    targetName: file.displayName,
                    ...options
                  });
                }}
                onFilesChanged={() => refreshProjectWorkSpace(files.id).then(() => undefined)}
                focusId={'item' in route ? route.item : undefined}
                desktopApp={desktopBridge ? undefined : { link: `creativeworkos://open${pathOfRoute(files.projectId ? { view: 'project', projectId: files.projectId, destination: 'work_space', dashboardOpen: false } : { view: 'workspace', part: 'others' })}`, download: appDownload }}
                appLink={desktopBridge ? undefined : appLink(route)}
                onUpdateMany={async (chosen, patch) => {
                  const failed = await eachFile(chosen, (entry) => actions.saveDetails(entry, patch));
                  await refreshProjectWorkSpace(files.id);
                  return failed;
                }}
                onPasteIntoFolder={async (targetFolder) => {
                  if (!workSpaceClipboard) return false;
                  const srcEntry = workSpaceEntries.find(
                    (e) => e.sourceIdentityId === workSpaceClipboard.sourceIdentityId
                  );
                  if (!srcEntry) return false;
                  if (!desktopBridge) {
                    setWorkSpaceActionError('Files are pasted in the desktop app.');
                    return false;
                  }
                  try {
                    await runFileAction(desktopBridge, {
                      operation: workSpaceClipboard.intent === 'cut' ? 'move' : 'copy',
                      sourceIdentityId: srcEntry.sourceIdentityId,
                      sourceContextId: files.id,
                      destinationConnectionId: targetFolder.connectionId,
                      destinationFolderIdentityId: targetFolder.sourceIdentityId,
                      targetName: srcEntry.displayName,
                      collisionPolicy: 'keep_both',
                      crossProviderApproved: workSpaceClipboard.intent === 'cut'
                    });
                    if (workSpaceClipboard.intent === 'cut') setWorkSpaceClipboard(null);
                    await refreshProjectWorkSpace(files.id);
                    return true;
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'It could not be pasted. Try again.');
                    return false;
                  }
                }}
                onSetVisibility={(entry, hidden) => actions.onSetVisibility(entry.inclusionId, hidden)}
                onRemoveInclusion={(entry) => actions.onRemoveInclusion(entry.inclusionId)}
                onRestoreInclusion={actions.onRestoreInclusion}
                onTogglePin={async (entry) => {
                  const personalTargetKind = entry.isDirectory ? 'work_space_folder' : 'work_space_file';
                  try {
                    await handleToggleQuickAccessPin({
                      targetKind: personalTargetKind,
                      targetId: entry.inclusionId,
                      projectId: files.projectId,
                      label: entry.displayName,
                      currentlyPinned: entry.pinned
                    });
                    await refreshProjectWorkSpace(files.id);
                  } catch (err) {
                    setWorkSpaceActionError(err instanceof Error ? err.message : 'The Pin could not be changed. Try again.');
                  }
                }}
                onDisconnectConnection={(conn) => actions.onDisconnectSource(conn.connectionId)}
                onReconnectConnection={(conn) => actions.onReconnectSource(conn.connectionId)}
                onForgetConnection={(conn) => actions.onForgetSource(conn.connectionId)}
                onLocateEntry={(entry) => actions.onLocateSource(entry.sourceIdentityId, false)}
                onUpdateMetadata={async (entry, patch) => {
                  setWorkSpaceActionError(null);
                  try {
                    if (isOffline && !desktopBridge) {
                      await saveLocalWorkSpaceMetadataDraftAndQueueSync({
                        inclusionId: entry.inclusionId,
                        projectId: files.id,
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
                    await actions.saveDetails(entry, patch);
                    await refreshProjectWorkSpace(files.id);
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
                        err instanceof Error ? err.message : 'The change could not be saved. Try again.'
                      );
                    }
                  }
                }}
                onResolveMetadataConflict={async (resolution) => {
                  if (!workSpaceConflict) return;
                  const conflict = workSpaceConflict;
                  setWorkSpaceConflict(null);
                  if (resolution === 'keep_authoritative') {
                    const theirs = conflict.authoritativeContent;
                    const localId = localFileIds.current.get(conflict.inclusionId);
                    if (desktopBridge && localId) {
                      await desktopBridge.updateSourceMetadata({
                        inclusionId: localId, contextId: files.id, description: theirs.description, stage: theirs.stage, progress: theirs.progress as WorkSpaceEntryItem['progress'],
                        referenceNumber: theirs.referenceNumber, serverFieldRevisions: theirs.fieldRevisions
                      });
                    }
                    await refreshProjectWorkSpace(files.id);
                    return;
                  }
                  const saved = await webApiClient.updateInclusionMetadata(conflict.inclusionId, {
                    ...conflict.localPatch,
                    expectedRevision: conflict.authoritativeRevision,
                    baseFieldRevisions: conflict.authoritativeContent.fieldRevisions
                  });
                  const localId = localFileIds.current.get(conflict.inclusionId);
                  if (desktopBridge && localId) {
                    await desktopBridge.updateSourceMetadata({
                      inclusionId: localId,
                      contextId: files.id,
                      ...conflict.localPatch,
                      serverFieldRevisions: saved.fieldRevisions
                    });
                  }
                  await refreshProjectWorkSpace(files.id);
                }}
              />
    );
  };
  const myWorkSwitch = (value: MyWorkPart) => <MyWorkSwitch value={value} onChange={(part) => setRoute(part === 'Projects' ? { view: 'projects_browser' } : { view: 'workspace', ...(part === 'Others' ? { part: 'others' as const } : {}) })} />;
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
                <Button variant="secondary" onClick={() => setRoute({ view: 'projects_browser' })}>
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
            <Button variant="secondary" onClick={() => setRoute({ view: 'home' })}>
              Go to Home
            </Button>
          }
        />
      );
    }
    switch (route.view) {
      case 'notifications': return notificationList(false);
      case 'workspace':
        return accountIdState ? (
          <div className="cw-project-page">
            {renderFiles({ id: accountIdState, projectId: null, name: 'My Work', scope: 'personal_workspace', access: orgLifecycle === 'active' ? 'full' : 'view', lifecycle: 'active' }, inOthers(route)
              ? { title: 'Others', about: 'others' as const, switcher: myWorkSwitch('Others') }
              : {
                title: 'My Work',
                about: 'my_work' as const,
                switcher: myWorkSwitch('All'),
                projects: (
                  <MyWorkProjects
                    projects={browserProjects}
                    loadState={listState('projects')}
                    recentProjectIds={recentProjectIds}
                    facts={projectFacts}
                    view={workSpacePreferences.myWorkProjectsView}
                    onChangeView={(patch) => handleUpdateWorkSpacePreferences({
                      ...workSpacePreferences,
                      myWorkProjectsView: { ...workSpacePreferences.myWorkProjectsView, ...patch }
                    })}
                    onOpen={(projectId) => setRoute({ view: 'project', origin: 'projects', projectId, destination: 'work_space', dashboardOpen: false })}
                    onShowAll={() => setRoute({ view: 'projects_browser' })}
                    onNewProject={orgLifecycle !== 'restricted' ? openNewProjectDialog : undefined}
                    onNewGroup={orgLifecycle !== 'restricted' && (role === 'owner' || role === 'admin') ? () => setRoute({ view: 'projects_browser' }) : undefined}
                    onReload={() => void syncWorkspaceState()}
                  />
                )
              })}
          </div>
        ) : null;
      case 'my_work':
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
              openItem(null);
              void refreshPersonalBoards();
            }}
            onOpenBoard={(boardId) => openItem(boardId)}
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
              openItem(null);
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
                status: 'open',
                priority: 'medium'
              });
              return { taskId: res.task.id };
            }}
            onSetRecordProgress={async (item, value) => {
              const id = item.sourceTargetId!, { rowRevision, fieldRevisions, options } = item.recordProgress!;
              const base = { expectedRevision: rowRevision, baseFieldRevisions: fieldRevisions };
              const now = async () => (await webApiClient.getVisualBoardWorkspace(item.boardId)).items.find((one) => one.id === item.id)?.recordProgress;
              try {
                if (item.sourceTargetKind !== 'task') {
                  const saved = await webApiClient.updateInclusionMetadata(id, { ...base, progress: value as WorkSpaceEntryItem['progress'] });
                  return { progress: { value, options, rowRevision: saved.rowRevision, fieldRevisions: saved.fieldRevisions } };
                }
                await webApiClient.updateTask(id, { ...base, status: value });
                // What may be chosen next depends on the new status.
                return { progress: await now() };
              } catch (err) {
                if (err instanceof ApiClientError && err.statusCode === 409) return { progress: await now(), changedElsewhere: true };
                throw err;
              }
            }}
            onOpenCwosRecord={(item) => {
              const kind = item.sourceTargetKind;
              const targetId = item.sourceTargetId;
              const projId = item.sourceProjectId;
              if (kind === 'project' && targetId) {
                openPersonalProject(targetId);
              } else if (kind === 'project_note' && projId) {
                setRoute({ view: 'project', origin: 'my_work', projectId: projId, destination: 'notes', dashboardOpen: false, item: targetId ?? undefined });
              } else if (kind === 'task' && targetId) {
                openTask(targetId, projId);
              } else if (kind === 'meeting' && targetId) {
                openMeeting(targetId, projId);
              } else if (kind === 'schedule_event' && targetId) {
                openScheduleItem(targetId, projId);
              } else if (kind === 'member' || kind === 'team') {
                setRoute({ view: 'people', list: kind === 'team' ? 'teams' : 'members', item: targetId ?? undefined });
              } else if (kind === 'contact_person' || kind === 'contact_company') {
                setRoute({ view: 'contacts', list: kind === 'contact_company' ? 'companies' : 'people', item: targetId ?? undefined });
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
            onOpenBoard={(boardId, itemId) => { boardItemToShow.current = itemId ?? null; openItem(boardId); }}
            onCreateBlankBoard={async (name, description) => {
              const created = await webApiClient.createPersonalBoard({ name, description });
              await refreshPersonalBoards();
              openItem(created.board.id);
            }}
            onInstantiateTemplate={async (templateId, name) => {
              const ws = await webApiClient.instantiateBoardTemplate({ templateId, name });
              await refreshPersonalBoards();
              openItem(ws.board.id);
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
              loadState={listState('projects')}
              onReload={() => void syncWorkspaceState()}
              projects={browserProjects}
              sections={sections}
              subsections={subsections}
              facts={projectFacts}
              view={workSpacePreferences.projectsView}
              onChangeView={(patch) => handleUpdateWorkSpacePreferences({ ...workSpacePreferences, projectsView: { ...workSpacePreferences.projectsView, ...patch } })}
              folderId={route.folder ?? null}
              onOpenFolder={(folder) => setRoute({ view: 'projects_browser', ...(folder ? { folder } : {}) })}
              lifecycleFilter={projectsLifecycleFilter}
              onChangeLifecycleFilter={setProjectsLifecycleFilter}
              switcher={myWorkSwitch('Projects')}
              canCreateProject={orgLifecycle !== 'restricted'}
              canManageHierarchy={(role === 'admin' || role === 'owner') && !isOffline}
              readOnlyOrg={orgLifecycle === 'restricted' || isOffline}
              isOffline={isOffline}
              onOpenNewProject={openNewProjectDialog}
              recentProjectIds={recentProjectIds}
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
              onOpenProjectSettings={(projectId) =>
                setRoute({
                  view: 'project',
                  origin: 'projects',
                  projectId,
                  destination: 'settings',
                  dashboardOpen: false
                })
              }
              onOpenOriginalLocation={openOriginalProjectLocation}
              onOpenStorageConnections={
                role === 'admin' || role === 'owner'
                  ? () => setRoute({ view: 'org_settings', tab: 'connections' })
                  : undefined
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
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to remove Group');
                  })
              }
              onCreateSubsection={(sectionId, name) =>
                webApiClient
                  .createProjectSubsection(sectionId, name)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to create Subgroup');
                  })
              }
              onRenameSubsection={(subsectionId, name, expectedRevision) =>
                webApiClient
                  .updateProjectSubsection(subsectionId, { name, expectedRevision })
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to rename Subgroup');
                  })
              }
              onDeleteSubsection={(subsectionId) =>
                webApiClient
                  .deleteProjectSubsection(subsectionId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to remove Subgroup');
                  })
              }
              onReorderHierarchy={(payload) =>
                webApiClient
                  .reorderProjectHierarchy(payload)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'The order could not be changed. Try again.');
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
              onExportProjects={(projectIds) =>
                setExportTarget({
                  scope: 'project',
                  label: orgName || 'Projects',
                  projectIds,
                  multiSelect: true
                })
              }
              onCopyProjectLink={copyProjectLink}
              onUpdateProject={async (projectId, patch) => {
                await webApiClient.updateProjectDetails(projectId, patch);
                await syncWorkspaceState();
                showToast(patch.name ? 'Project renamed' : patch.coverUrl ? 'Cover changed' : 'Cover removed');
              }}
              onEditProjectInformation={(projectId) => setRoute({ view: 'project', origin: 'projects', projectId, destination: 'about', dashboardOpen: false })}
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
              onPermanentlyDeleteProject={(projectId) =>
                webApiClient
                  .permanentlyDeleteProject(projectId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to permanently delete Project');
                    throw err;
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
              // The open page listens to this command. Its key does the same.
              ...(route.dashboardOpen || route.destination === 'about' ? [{ id: 'customise', label: 'Customise layout', onSelect: () => { invokeWorkspaceShortcut('customiseLayout'); } }] : [])
            ]}
            moreActions={[]}
            onOpenDashboard={() => setRoute({ ...route, dashboardOpen: !route.dashboardOpen, item: undefined, folder: undefined })}
            onSelectDestination={(dest) => {
              setTemporaryDashboardFilter(null);
              setRoute({ ...route, destination: dest, dashboardOpen: false, item: undefined, folder: undefined });
            }}
            dashboardContent={
              !projectDashboardData || projectDashboardData.projectId !== proj.id ? (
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
                  onOpenSchedule={() =>
                    setRoute({ ...route, dashboardOpen: false, destination: 'project_schedule', item: undefined, folder: undefined })
                  }
                  onOpenMeeting={(meetingId) => openMeeting(meetingId, proj.id)}
                  onOpenEvent={(eventId) => openScheduleItem(eventId, proj.id)}
                  onAddFiles={canCaptureInProject ? () => setRoute({ ...route, dashboardOpen: false, destination: 'work_space', item: undefined, folder: undefined }) : undefined}
                  onAddTask={canCaptureInProject ? () => startCapture('createTask', captureDestination('project_tasks', 'tasks')) : undefined}
                  onPlanMeeting={canCaptureInProject && !isOffline ? () => startCapture('createMeeting', captureDestination('project_meetings', 'meetings')) : undefined}
                  onOpenWorkSpace={() => setRoute({ ...route, dashboardOpen: false, destination: 'work_space', item: undefined, folder: undefined })}
                  onDrillDownWorkSpace={(filter) => {
                    setTemporaryDashboardFilter(filter as { progress?: '__UNSET__' | 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete'; stage?: string }); // view maps Not set → '__UNSET__'
                    setRoute({ ...route, dashboardOpen: false, destination: 'work_space', item: undefined, folder: undefined });
                  }}
                  chartsKey={`cwos_dashboard_hidden_charts:${accountIdState}`}
                  onDrillDownTasks={(filter) => {
                    setRoute({ ...route, dashboardOpen: false, destination: 'project_tasks', item: undefined, folder: undefined });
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
            {route.destination === 'settings' ? (
              <ProjectSettingsView
                project={{ ...proj, description: firstWords(proj.aboutContent) }}
                sections={sections}
                subsections={subsections}
                connections={workSpaceConnections}
                memberCount={projectTeamData?.projectId === proj.id ? projectTeamData.members.length : undefined}
                teamCount={projectTeamData?.projectId === proj.id ? projectTeamData.linkedTeams.length : undefined}
                readOnlyOrg={orgLifecycle === 'restricted'}
                isOffline={isOffline}
                hasDesktopCompanion={Boolean(desktopBridge)}
                onUpdateProject={async (patch) => {
                  await webApiClient.updateProjectDetails(proj.id, patch);
                  await syncWorkspaceState();
                }}
                onUpdateDescription={async (desc) => {
                  await webApiClient.updateProjectAbout(proj.id, {
                    content: desc ? `<p>${desc.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>` : '',
                    expectedAboutRevision: proj.aboutRevision ?? 1
                  });
                  await syncWorkspaceState();
                }}
                onMoveProject={async (sectionId, subsectionId) => {
                  await webApiClient.moveProjectHierarchy(proj.id, {
                    sectionId,
                    subsectionId,
                    expectedHierarchyRevision: proj.hierarchyRevision
                  });
                  await syncWorkspaceState();
                }}
                onOpenOriginalLocation={() => openOriginalProjectLocation(proj.id, proj.name)}
                onReconnectConnection={async (conn) => {
                  if (!desktopBridge) return;
                  const r = await desktopBridge.reconnectSource({ connectionId: conn.connectionId });
                  if (!r.reconnected) {
                    const picked = await desktopBridge.selectSourceFolder(proj.id);
                    if (!picked.cancelled) {
                      await desktopBridge.reconnectSource({ connectionId: conn.connectionId, selectionToken: picked.selectionToken });
                    }
                  }
                  await refreshWorkSpaceRef.current?.(proj.id);
                }}
                onOpenTeam={() => setRoute({ ...route, destination: 'team', dashboardOpen: false })}
                onOpenOverview={() => setRoute({ ...route, destination: 'about', dashboardOpen: false })}
                onExportProject={() => setExportTarget({ scope: 'project', projectId: proj.id, label: proj.name })}
                onArchiveProject={async () => {
                  await webApiClient.archiveProject(proj.id);
                  await syncWorkspaceState();
                  showToast(`“${proj.name}” archived`);
                }}
                onRestoreProject={async () => {
                  await webApiClient.restoreProject(proj.id);
                  await syncWorkspaceState();
                  showToast(`“${proj.name}” restored to active Projects`);
                }}
                onTrashProject={async () => {
                  await webApiClient.trashProject(proj.id);
                  await syncWorkspaceState();
                  setRoute({ view: 'projects_browser' });
                  showToast(`“${proj.name}” moved to Trash`);
                }}
              />
            ) : route.destination === 'team' ? (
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
            ) : route.destination === 'about' || route.destination === 'notes' || route.destination === 'documents' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                <ProjectOverviewView
                  key={proj.id}
                  page={route.destination}
                  openNoteId={route.destination === 'notes' ? openRecordId : null}
                  onOpenNote={openItem}
                  onOpenPage={(page, item) => setRoute({ ...route, dashboardOpen: false, destination: page, item })}
                  onCopyLink={(noteId) => copyLink(`/projects/${proj.id}/notes/${noteId}`)}
                  onNewNote={canCaptureInProject && !isOffline ? () => startCapture('createNote', { view: 'project', origin: 'projects', projectId: proj.id, dashboardOpen: false, destination: 'notes' }) : undefined}
                  kept={keptByProj[proj.id] ?? []}
                  onToggleKept={(item, keep) => void toggleKept(proj.id, item, keep)}
                  facts={[
                    { label: 'Group', value: [sections.find((x) => x.id === proj.sectionId)?.name, subsections.find((x) => x.id === proj.subsectionId)?.name].filter(Boolean).join(' / ') || 'None' },
                    { label: 'Status', value: { active: 'Active', archived: 'Archived', trashed: 'In Trash' }[proj.lifecycle ?? 'active'] },
                    { label: 'Your access', value: { full: 'Full', edit: 'Can edit', view: 'Can view' }[proj.effectiveAccess ?? 'view'] },
                    ...(workSpaceConnections.length ? [{ label: 'Storage folder', value: workSpaceConnections.map((c) => c.displayName).join(', ') }] : [])
                  ]}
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
                      // Known only for the version the server named. After a change here it would name the wrong person.
                      updatedByName: noteEditorsByProj[proj.id]?.find((editor) => editor.id === d.id && editor.rowRevision === d.rowRevision && (!d.syncState || d.syncState === 'server_accepted'))?.name,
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
                  isOffline={isOffline}
                  attachmentActions={noteAttachmentActions(proj.id)}
                  allDocumentsEntries={overviewAllDocsByProj[proj.id] ?? []}
                  onOpenDocumentFile={async (entry) => {
                    if (desktopBridge) {
                      await desktopBridge.openVerifiedSource({
                        sourceIdentityId: entry.physicalIdentityId,
                        contextId: proj.id
                      });
                    }
                  }}
                  addDocuments={isOffline ? undefined : { ...fileActions({ id: proj.id, scope: 'project_documents' }, projectDocumentsConnsByProj[proj.id] ?? []), desktopApp: documentsInApp(proj.id) }}
                  renderDocumentsBrowser={({ focusedFolderPath, onClearFocusedFolder }) => (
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
                      onFindInside={insideReader ? async (query, signal) => new Set((await insideReader(query, [{ contextId: proj.id, scope: 'project_documents', projectId: proj.id }], signal)).found.map(({ entry }) => entry.sourceIdentityId)) : undefined}
                      desktopApp={documentsInApp(proj.id)}
                      entries={projectDocumentsEntriesByProj[proj.id] ?? []}
                      connections={projectDocumentsConnsByProj[proj.id] ?? []}
                      preferences={projectDocumentsPrefs}
                      focusedFolderPath={focusedFolderPath}
                      focusId={route.item}
                      appLink={desktopBridge ? undefined : appLink(route)}
                      keptIds={new Set((keptByProj[proj.id] ?? []).filter((k) => k.kind === 'document').map((k) => k.id))}
                      onToggleKept={(entry, kept) => void toggleKept(proj.id, { kind: 'document', id: entry.inclusionId }, !kept)}
                      onClearFocusedFolder={onClearFocusedFolder}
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
                      {...fileActions({ id: proj.id, scope: 'project_documents' }, projectDocumentsConnsByProj[proj.id] ?? [])}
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
              </div>
            ) : route.destination === 'work_space' ? (
              renderFiles({ id: proj.id, projectId: proj.id, name: proj.name, scope: 'work_space', access: proj.effectiveAccess ?? 'view', lifecycle: proj.lifecycle ?? 'active' })
            ) : route.destination === 'project_library' ? (
              <LibraryView
                scope="project_library"
                hasDesktopCompanion={Boolean(desktopBridge)}
                loadState={listState(`library:${proj.id}`)}
                projectId={proj.id}
                title="Project Library"
                focusId={route.item}
                folderId={route.folder ?? null}
                appLink={desktopBridge ? undefined : appLink(route)}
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
                {...libraryActions({ id: proj.id, scope: 'project_library' }, projectLibraryConnsByProj[proj.id] ?? [])}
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
                  setRoute({ view: 'contacts', list: kind === 'person' ? 'people' : 'companies', item: contactId });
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
            onSelect={(next, how) => setRoute({ view: 'chat', ...next }, how)}
            onOpenProject={(projectId) => setRoute({ view: 'project', origin: 'projects', projectId, destination: 'work_space', dashboardOpen: false })}
            onOpenRecord={openChatRecord}
            onBack={() => goBack.current()}
            onOpenUploadSettings={() => { setShowChatSettings(true); setRoute({ view: 'org_settings', tab: 'general' }); }}
          />
        ) : null;

      case 'org_settings': {
        if (role !== 'admin' && role !== 'owner') {
          return (
            <ContextualState
              kind="error"
              headingLevel={1}
              title="Unavailable"
              message="Only Admins and Owners can open Organisation Settings."
            />
          );
        }
        const safeTab = role !== 'owner' && route.tab === 'management' ? 'general' : route.tab;
        const saveOrgGeneralInfo = async (payload: OrgGeneralSettingsData) => {
          if (!orgId) return;
          const updated = await webApiClient.updateOrgGeneralSettings(orgId, { ...payload });
          const g = (updated as { general?: Partial<OrgGeneralSettingsData> }).general;
          const nextLogo = g && 'logoUrl' in g ? (g.logoUrl ?? null) : payload.logoUrl;
          const nextName = g?.displayName ?? payload.displayName;
          const nextShowName = g && 'showOrgNameOnHome' in g ? Boolean(g.showOrgNameOnHome) : Boolean(payload.showOrgNameOnHome ?? showOrgNameOnHome);
          setOrgLogoUrl(nextLogo);
          setOrgName(nextName);
          setShowOrgNameOnHome(nextShowName);
          setBootstrap((prev) =>
            prev && prev.activeMembership
              ? {
                  ...prev,
                  activeMembership: {
                    ...prev.activeMembership,
                    orgName: nextName,
                    orgLogoUrl: nextLogo,
                    showOrgNameOnHome: nextShowName
                  }
                }
              : prev
          );
          setOrgGeneralSettings({
            displayName: nextName,
            logoUrl: nextLogo,
            showOrgNameOnHome: nextShowName,
            website: g?.website ?? payload.website,
            contactEmail: g?.contactEmail ?? payload.contactEmail,
            phoneNumber: g?.phoneNumber ?? payload.phoneNumber,
            address: g?.address ?? payload.address
          });
          const existingHint = loadOfflineSessionHint();
          if (existingHint && existingHint.orgId === orgId) {
            saveOfflineSessionHint({ ...existingHint, orgName: nextName, orgLogoUrl: nextLogo, showOrgNameOnHome: nextShowName });
          }
        };
        return (
          <section className="cw-settings-page" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <h1>{{ general: 'Studio details', branding: 'Branding', connections: 'Storage', billing: 'Subscription & Billing', management: 'Ownership' }[safeTab]}</h1>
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
                onSaveGeneralInfo={saveOrgGeneralInfo}
                onSaveStages={saveStudioStages}
              />
              <ChatOrgSettingsPanel readOnly={isOffline || orgLifecycle !== 'active'} reveal={showChatSettings} onRevealed={() => setShowChatSettings(false)} />
              </>
            ) : safeTab === 'branding' ? (
              <OrgSettingsBrandingPanel
                orgName={orgName ?? ''}
                orgLogoUrl={orgLogoUrl}
                showOrgNameOnHome={showOrgNameOnHome}
                generalSettings={orgGeneralSettings}
                orgLifecycle={orgLifecycle}
                isOffline={isOffline}
                previewUserName={
                  (myProfile as { preferredDisplayName?: string | null } | null)?.preferredDisplayName ||
                  myProfile?.displayName ||
                  profileName ||
                  bootstrap?.account?.displayName ||
                  null
                }
                onSaveGeneralInfo={saveOrgGeneralInfo}
              />
            ) : safeTab === 'connections' ? (
              <StorageConnectionsPanel
                overview={storageOverview}
                isDesktop={Boolean(desktopBridge)}
                desktopAppLink={desktopBridge ? null : 'creativeworkos://open/org-settings/connections'}
                loading={orgConnectionsLoading && orgManagedConnections.length === 0}
                organisationConnections={orgManagedConnections}
                readOnly={orgLifecycle !== 'active'}
                isOffline={isOffline}
                onConnect={async (provider) => {
                  await desktopBridge!.connectStorage({ provider });
                  await refreshStorageOverview();
                }}
                onSignIn={async (provider) => {
                  await desktopBridge!.signInToCloud({ provider });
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
                onManageMembers={() => setRoute({ view: 'people', list: 'manage' })}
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
            list={route.list ?? 'members'}
            openId={route.item ?? null}
            onOpen={(list, id) => setRoute({ view: 'people', list, item: id ?? undefined })}
            onMessage={chatClient ? async (accountId) => { const chat = await chatClient.api.create({ kind: 'direct', accountId }); setRoute({ view: 'chat', conversationId: chat.id }); } : undefined}
            actions={{
              listActiveMembers: (q) => webApiClient.listActiveMembers(q),
              getMemberDetails: (id) => webApiClient.getMemberDetails(id),
              updateMemberProfile: (id, payload) => webApiClient.updateMemberProfile(id, payload),
              listManageMembers: (q) => webApiClient.listManageMembers(q),
              listManageInvitations: (q) => webApiClient.listManageInvitations(q),
              listFormerMembers: (q) => webApiClient.listFormerMembers(q),
              listWindowsAccounts: () => webApiClient.listWindowsAccounts(),
              setWindowsAccount: (id, account) => webApiClient.setWindowsAccount(id, account),
              inviteMember: (email, delivery) => webApiClient.inviteMember(orgId, email, delivery),
              invitationShareLink: async (id) => {
                const config = await webApiClient.getEntryConfig();
                const origin = config.webAddress || (!desktopBridge ? window.location.origin : null);
                if (!origin) throw new Error('Ask your administrator to configure the browser address for this server.');
                const { token } = await webApiClient.createInvitationShareLink(orgId, id);
                const url = new URL('/', origin);
                url.hash = new URLSearchParams({ invite: token }).toString();
                return url.href;
              },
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
          <section className="cw-settings-page" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--cw-space-3)',
                flexWrap: 'wrap'
              }}
            >
              <h1>{{ info: 'My Profile', security: 'Account & Security', preferences: 'General', notifications: 'Notifications', shortcuts: 'Keyboard shortcuts', trash: 'Trash' }[route.tab]}</h1>
            </div>
            {route.tab === 'info' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                <section data-testid="profile-photo-section" className="cw-settings-card">
                  <h2>Photo</h2>
                  <ImageAssetPicker
                    kind="avatar"
                    label="Profile Photo"
                    currentUrl={myProfile?.avatarUrl ?? null}
                    canEdit={!isOffline && orgLifecycle === 'active'}
                    emptyHint="Your initials show until you choose a photo."
                    emptyMark={<Avatar name={profileName || userEmail} size={56} />}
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
                  title="About you"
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
                        showToast('Your details are saved.');
                      })
                      .catch((err) => {
                        setProfileError(err instanceof Error ? err.message : 'Your details could not be saved. Try again.');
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
                        <strong>Email:</strong> {userEmail}. You change it in Account & Security.
                      </div>
                    </div>
                  ) : (
                    <Facts quiet rows={[['Name', profileName], ['Designation', profileDesignation], ['Phone', profilePhone], ['Email', userEmail]]} />
                  )}
                </StructuredFormWrapper>

                <section className="cw-settings-card">
                  <h2>Set by your studio</h2>
                  <p>An Admin or Owner changes these on the People page.</p>
                  <Facts quiet rows={[['Extension', myProfile?.extension], ['Employee ID', myProfile?.employeeId], ['Teams', myProfile?.teams.map((t) => t.name).join(', ') || 'In no Team']]} />
                </section>
              </div>
            ) : route.tab === 'notifications' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                <ProfileNotificationPreferencesPanel />
                {chatClient ? <ChatPreferences client={chatClient} /> : null}
              </div>
            ) : route.tab === 'shortcuts' ? (
              <div>
                {accountIdState ? (
                  <section aria-labelledby="shortcut-preferences-title" data-testid="shortcut-preferences">
                    <h2 id="shortcut-preferences-title" className="cw-sr-only">Keys for each command</h2>
                    <p style={{ margin: '0 0 var(--cw-space-2)', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      Change a key, or choose Disabled to turn a shortcut off. A key already in use shows which command has it, so two commands never share one.
                    </p>
                    {shortcutPreferenceError ? <p role="alert">Could not save this shortcut. Choose an available key and try again.</p> : null}
                    <div className="cw-keys">{(Object.keys(workspaceShortcuts) as WorkspaceShortcut[]).filter((command) => {
                      const needle = shortcutQuery.trim().toLowerCase();
                      return !needle || `${workspaceShortcuts[command].label} ${workspaceShortcuts[command].scope} ${workspaceShortcutLabel(command)}`.toLowerCase().includes(needle);
                    }).map((command) => (
                      <React.Fragment key={command}>
                        <label htmlFor={`shortcut-${command}`}>{workspaceShortcuts[command].label}</label>
                        <ShortcutKeySelect command={command} value={currentShortcutKey(command) ?? ''} onChoose={chooseShortcutKey} />
                        <span>{workspaceShortcuts[command].scope}</span>
                      </React.Fragment>
                    ))}</div>
                    {(() => {
                      const needle = shortcutQuery.trim().toLowerCase();
                      const fixedMatches = fixedShortcuts.filter((shortcut) =>
                        !needle || `${shortcut.label} ${shortcut.windows} ${shortcut.mac} ${shortcut.scope}`.toLowerCase().includes(needle));
                      return fixedMatches.length ? (
                    <>
                    <h3 style={{ fontSize: '13px', margin: 'var(--cw-space-4) 0 var(--cw-space-2)' }}>Fixed keys</h3>
                    <div className="cw-keys" style={{ marginBottom: 'var(--cw-space-3)' }}>
                      {fixedMatches.map((shortcut) => (
                        <React.Fragment key={shortcut.label}>
                          <span>{shortcut.label}</span><span><kbd>{/Mac/.test(navigator.platform) ? shortcut.mac : shortcut.windows}</kbd></span><span>{shortcut.scope}</span>
                        </React.Fragment>
                      ))}
                    </div>
                    </>
                      ) : null;
                    })()}
                    <Button onClick={() => setShortcutPreferenceError(!shortcutPreferences.reset())}>
                      Reset shortcuts to defaults
                    </Button>
                  </section>
                ) : null}
              </div>
            ) : route.tab === 'trash' ? (
              <CommonTrashView
                trashedProjects={projects
                  .filter((p) => p.lifecycle === 'trashed')
                  .map((p) => ({
                    id: p.id,
                    name: p.name,
                    trashedAt: p.trashedAt ?? null,
                    effectiveAccess: p.effectiveAccess,
                    sectionName: sections.find((s) => s.id === p.sectionId)?.name ?? null,
                  }))}
                isOffline={isOffline}
                onAfterChange={async () => {
                  await syncWorkspaceState();
                  await refreshPersonalBoards();
                }}
              />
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
                <section className="cw-settings-card">
                  <h2>Appearance</h2>
                  <AppearanceSwitcher value={appearance} onChange={setAppearance} />
                  <MotionPreferenceToggle />
                </section>
                {import.meta.env.DEV ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
                    <strong style={{ fontSize: '14px' }}>Development Demo Data</strong>
                    <div>
                      <Button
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
                {persistenceDiag ? (
                  <section className="cw-settings-card">
                    <h2>Offline work in this browser</h2>
                    <p>{persistenceDiag.indexedDbSupported ? persistenceDiag.limitationNote : 'This browser cannot keep offline work. Stay online, or use the desktop app.'}</p>
                  </section>
                ) : null}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                {orgId ? <OwnershipRequests orgId={orgId} orgName={orgName ?? 'this Organisation'} isOffline={isOffline} onAccepted={reloadAuthority} /> : null}
                <PlatformAdministration email={userEmail} offline={isOffline} />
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
                  consequence="You lose access to its Projects, Teams and files at once. What you wrote stays with the Organisation, and your own account stays."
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
                        forgetConversations();
                        setRoute({ view: 'home' }, 'replace');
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

      case 'help':
        return <HelpPage role={role} restricted={orgLifecycle === 'restricted'} topic={route.topic} onOpen={(topic) => setRoute({ view: 'help', topic })} onGo={setRoute}
          guideDisabled={!onboarding.state || isOffline} onRestartGuide={restartGuide} onAsk={isOffline ? undefined : (question) => void submitQuery(question)} />;

      case 'library': {
        const editableProjOptions = projects
          .filter((p) => p.lifecycle === 'active' && (p.effectiveAccess === 'edit' || p.effectiveAccess === 'full'))
          .map((p) => ({ projectId: p.id, projectName: p.name }));
        if (!orgId) return null;
        return (
          <LibraryView
            scope="organisation_library"
            focusId={route.view === 'library' ? route.item : undefined}
            folderId={route.view === 'library' ? route.folder ?? null : null}
            appLink={desktopBridge ? undefined : appLink(route)}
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
            {...libraryActions({ id: orgId, scope: 'organisation_library' }, orgLibraryConnections)}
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
              setRoute({ view: 'contacts', list: 'people', item: personId });
            }}
            onSelectCompany={async (companyId) => {
              setRoute({ view: 'contacts', list: 'companies', item: companyId });
            }}
            onClearSelection={() => {
              openItem(null);
            }}
            list={route.list ?? 'people'}
            onSelectList={(list) => setRoute({ view: 'contacts', list })}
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

  const effectiveActivePinId =
    route.view === 'library' || (route.view === 'project' && route.origin === 'my_work')
      ? activePinId
      : null;

  /** The person's own menu, at the foot of the sidebar and on Home. */
  const accountMenu = {
    userDisplayName: profileName, userProviderIdentity: profileProviderIdentity, userEmail, userAvatarUrl: myProfile?.avatarUrl, appearance, onChangeAppearance: setAppearance,
    onOpenProfile: () => setRoute({ view: 'profile', tab: 'info' }), onOpenSettings: () => setRoute({ view: 'profile', tab: 'preferences' }),
    onOpenOrganisationSettings: role === 'admin' || role === 'owner' ? () => setRoute({ view: 'org_settings', tab: 'general' }) : undefined, userRole: role,
    onOpenHelp: () => setRoute({ view: 'help' }), onSignOut: () => void handleSignOut()
  };

  return (
    <OpenHelpContext.Provider value={openHelpTopic}>
    <LayoutContext.Provider value={layoutStore}>
    <PinContext.Provider value={pinStore}>
    <RecordToolsProvider value={recordTools}>
    <FolderAccessProvider value={folderAccess}>
    <ComposerServicesContext.Provider value={composerServices}>
    <ReauthenticationProvider
      methods={signInMethods}
      desktop={desktopBridge}
      returnTo={route.view === 'org_settings' && (route.tab === 'management' || route.tab === 'billing') ? route.tab : 'security'}
      startProviderProof={startProviderProof}
    >
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <ToastHost />
      {/* Home has no header (owner, 2026-12-25). What lies under the open window cannot be used until it is closed or minimized. */}
      <div style={{ display: 'contents' }} inert={aiOver}>
      {notificationsOpen && (
        <div className="cw-panel" ref={panel} role="dialog" aria-label="Notifications">
          {notificationList(true)}
        </div>
      )}

      {route.view === 'home' ? (
            <HomeHub
              role={role}
              orgName={orgName}
              orgLogoUrl={orgLogoUrl}
              showOrgNameOnHome={showOrgNameOnHome}
              orgLifecycle={orgLifecycle}
              preferredDisplayName={
                (myProfile as { preferredDisplayName?: string | null } | null)?.preferredDisplayName ?? null
              }
              userDisplayName={myProfile?.displayName || profileName || bootstrap?.account?.displayName || null}
              userEmail={userEmail}
              isOffline={isOffline}
              onNavigate={(dest) => {
                if (dest === 'my_work') setRoute({ view: 'workspace' });
                else if (dest === 'tasks' || dest === 'schedule' || dest === 'meetings' || dest === 'boards') setRoute({ view: 'my_work', section: dest });
                else if (dest === 'org_settings' || dest === 'storage') { if (role !== 'member') setRoute({ view: 'org_settings', tab: dest === 'storage' ? 'connections' : 'general' }); }
                else if (dest === 'settings') setRoute({ view: 'profile', tab: 'preferences' });
                else setRoute({ view: dest });
              }}
              onReviewSubscription={() => setRoute({ view: 'org_settings', tab: 'billing' })}
              onSubmit={submitQuery}
              onResume={ai.mode === 'minimized' ? () => moveAi({ type: 'resume', ...aiPlace }) : undefined}
              unreadNotifications={unreadCount}
              notificationsOpen={notificationsOpen}
              onOpenNotifications={() => {
                setNotificationsOpen(false);
                setRoute({ view: 'notifications' });
              }}
              account={accountMenu}
            />
      ) : (
      <NonHomeShell
        header={{
          onBack: () => goBack.current(), backTitle: historyAt() > 0 ? undefined : 'Back to the page above', onForward: canGoForward() ? () => window.history.forward() : undefined,
          onRefresh: async () => {
            const jobs: Promise<unknown>[] = [syncWorkspaceState()];
            if (route.view === 'project') jobs.push(refreshProjectWorkSpace(route.projectId));
            else if (route.view === 'workspace' && accountIdState) jobs.push(refreshProjectWorkSpace(accountIdState));
            await Promise.allSettled(jobs);
          },
          onSearch: (query) => submitQuery(query, undefined, { search: true }), isOffline, unreadNotificationsCount: unreadCount, notificationsOpen,
          onOpenNotifications: () => setNotificationsOpen((prev) => !prev), onOpenPageHelp: () => setRoute({ view: 'help', topic: helpPageOf(route) })
        }}
        orgName={orgName ?? ''}
        orgLogoUrl={orgLogoUrl}
        account={accountMenu}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        mobile={mobile}
        settingsMenu={isSettingsRoute(route) ? {
          title: route.view === 'help' ? 'Help & Guides' : route.view === 'org_settings' ? 'Organisation Settings' : 'Profile & Settings',
          backLabel: 'Back to work',
          onBack: () => setRoute(beforeSettings.current),
          groups: route.view === 'org_settings'
            ? (role === 'admin' || role === 'owner' ? [{
                label: 'Organisation Settings',
                items: ([['general', 'Studio details', <OrganisationIcon key="i" />], ['branding', 'Branding', <PictureIcon key="i" size={15} />], ['connections', 'Storages', <StorageIcon key="i" size={15} />], ['billing', 'Subscription & Billing', <BillingIcon key="i" />], ...(role === 'owner' ? [['management', 'Ownership', <MeetingsIcon key="i" size={15} />]] : [])] as Array<[OrgSettingsTab, string, React.ReactNode]>)
                  .map(([id, label, icon]) => ({ id: `org-${id}`, label, icon, active: route.tab === id, onSelect: () => setRoute({ view: 'org_settings', tab: id }) }))
              }] : [])
            : route.view === 'help'
              ? [{ label: 'Help', items: [{ id: 'help', label: 'Help & Guides', icon: <HelpIcon />, active: true, onSelect: () => setRoute({ view: 'help' }) }] }]
              : [{
                  label: 'Profile & Settings',
                  items: ([['info', 'My Profile', <ProfileIcon key="i" />], ['security', 'Account & Security', <ShieldIcon key="i" />], ['preferences', 'General', <ProfileSettingsIcon key="i" />], ['notifications', 'Notifications', <BellIcon key="i" size={15} />], ['shortcuts', 'Keyboard shortcuts', <KeyboardIcon key="i" />], ['trash', 'Trash', <DeleteIcon key="i" size={15} />]] as Array<[ProfileTab, string, React.ReactNode]>)
                    .map(([id, label, icon]) => ({ id, label, icon, active: route.view === 'profile' && route.tab === id, onSelect: () => setRoute({ view: 'profile', tab: id }) }))
                }]
        } : null}
        fill={route.view === 'chat' || boardOpen}
        pageNav={boardOpen || route.view === 'chat' ? undefined : pageNav}
        active={effectiveActivePinId ? null : activePlace}
        onNavigate={(place) => {
          setActivePinId(null);
          if (mobile) setDrawerOpen(false);
          if (place === 'my_work') setRoute({ view: 'workspace' });
          else if (place === 'home' || place === 'library' || place === 'chat') setRoute({ view: place });
          else setRoute({ view: 'my_work', section: place });
        }}
        quickAccessPins={userPins}
        activePinId={effectiveActivePinId}
        onOpenQuickAccessItem={(pin) => void handleOpenQuickAccessItem(pin)}
        onUnpinQuickAccessItem={(pin) => void handleUnpinQuickAccessItem(pin)}
        onCopyQuickAccessLink={handleCopyQuickAccessLink}
        onReorderQuickAccess={(orderedPinIds) => void handleReorderQuickAccess(orderedPinIds)}
        orgLifecycle={orgLifecycle}
        role={role}
        onReviewSubscription={() => setRoute({ view: 'org_settings', tab: 'billing' })}
        chatUnread={unreadChat}
      >
        {route.view === 'workspace' || route.view === 'projects_browser' ? guideOffer : null}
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

      {route.view !== 'home' && (ai.mode === 'closed' || ai.mode === 'minimized') ? (
        <AiSearchPill resume={ai.mode === 'minimized'} onOpen={() => moveAi(ai.mode === 'minimized' ? { type: 'resume', ...aiPlace } : { type: 'open', ...aiPlace })} />
      ) : null}
      </div>

      <AiSearchWindow
        mode={ai.mode}
        activeId={ai.conversationId}
        conversations={aiConversations}
        onOpen={(conversationId) => moveAi({ type: 'show', conversationId })}
        onNew={() => { if (activeThread) moveAi({ type: 'show', conversationId: crypto.randomUUID() }); }}
        onRename={(id, title) => setThreads((prev) => prev.map((thread) => (thread.id === id ? { ...thread, title } : thread)))}
        onPin={(id, pinned) => setThreads((prev) => prev.map((thread) => (thread.id === id ? { ...thread, pinned } : thread)))}
        onDelete={deleteConversation}
        onMinimize={() => moveAi({ type: 'minimize' })}
        onClose={() => moveAi({ type: 'close' })}
        onMaximize={() => moveAi({ type: 'maximize' })}
        onDock={() => moveAi({ type: 'dock' })}
        {...(route.view === 'home' ? { onGoHome: () => moveAi({ type: 'minimize' }), onGoMyWork: () => setRoute({ view: 'workspace' }) } : {})}
        composer={(
          <AskSearchComposer key={ai.conversationId} variant="bottom" draftKey={ai.conversationId} generating={Boolean(activeThread?.turns.some((turn) => turn.status === 'loading'))}
            onStop={() => answering.current.get(ai.conversationId)?.abort()} onSubmit={(query, draft) => submitQuery(query, draft, { inWindow: true })} />
        )}
      >
        {conversation}
      </AiSearchWindow>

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

      {limiting ? <FolderAccessDialog key={limiting.inclusionId} name={limiting.displayName} load={() => webApiClient.getFolderAccess(limiting.inclusionId)} save={(choice) => webApiClient.setFolderAccess(limiting.inclusionId, choice)}
        onSaved={() => { if (route.view === 'project') for (const again of [refreshProjectWorkSpace, refreshProjectDocuments, refreshProjectLibrary]) void again(route.projectId); }} onClose={() => setLimiting(null)} /> : null}
      {summarising ? <SummariseRecordDialog record={summarising} onClose={() => setSummarising(null)} run={(requestId) => webApiClient.summariseRecord({ kind: summarising.kind, id: summarising.id, requestId })} /> : null}
      {addingToProjects ? (
        <AddToProjectsDialog items={addingToProjects} canCopy={Boolean(desktopBridge) && !isOffline} onClose={() => setAddingToProjects(null)}
          projects={projectChoices((p) => p.id !== openFilesId.current)}
          loadPlaces={async (projectId) => { const { entries, connections } = await readFiles(projectId, false); return folderPlaces(entries, connections, (entry) => entry.sourceIdentityId); }}
          onAdd={(items, projectIds) => addToProjects(items, projectIds, openFilesId.current!)} onCopy={(items, projectId, place, options) => copyToProject(items, projectId, place, options, openFilesId.current!)} />
      ) : null}
      {converting && accountIdState ? (
        <ConvertToProjectDialog items={converting} sections={sections} subsections={subsections} onClose={() => setConverting(null)}
          onCreate={async (input) => {
            await webApiClient.createProject({ idempotencyKey: input.projectId, ...input });
            // The desktop app checks access in its own copy, so that has to know the new Project first.
            await syncWorkspaceState();
          }}
          onAdd={(items, projectId) => addToProjects(items, [projectId], accountIdState, true)}
          onOpen={(projectId) => { showToast('The Project is ready. Your files stay where they are.'); setRoute({ view: 'project', origin: 'projects', projectId, destination: 'work_space', dashboardOpen: false }); }} />
      ) : null}
      {copyingFromLibrary ? (
        <AddToProjectsDialog items={copyingFromLibrary.entries.map((entry) => ({ ...entry, sourceIdentityId: entry.physicalIdentityId }))} copyTo={copyingFromLibrary.destination === 'work_space' ? 'Files' : 'Library'}
          copyInto={copyingFromLibrary.from.scope === 'organisation_library' ? { options: ['Files', 'Library'], onChange: (part) => setCopyingFromLibrary({ ...copyingFromLibrary, destination: part === 'Library' ? 'project_library' : 'work_space' }) } : undefined}
          canCopy={Boolean(desktopBridge) && !isOffline} onClose={() => setCopyingFromLibrary(null)} projects={projectChoices(copyingFromLibrary.from.scope === 'project_library' ? (p) => p.id === copyingFromLibrary.from.id : undefined)}
          loadPlaces={async (projectId) => { const { files, connections } = await readSection(copyingFromLibrary.destination, projectId, false); return folderPlaces(files, connections, (file) => file.sourceIdentityId); }}
          onAdd={async () => []} onCopy={copyFromLibrary} />
      ) : null}
      {addingFromWorkspace && accountIdState ? (
        <AddFromWorkspaceDialog projectName={addingFromWorkspace.name} load={async () => (await readFiles(accountIdState, false)).entries} onAdd={(items) => addToProjects(items, [addingFromWorkspace.projectId], accountIdState)}
          onOpenWorkspace={() => { setAddingFromWorkspace(null); setRoute({ view: 'workspace' }); }} onClose={() => setAddingFromWorkspace(null)} />
      ) : null}
      {addingFromStorage && desktopBridge ? (
        <ConnectedStorageDialog load={() => desktopBridge.getStorageOverview()} onConnect={async (provider) => { await desktopBridge.connectStorage({ provider }); }}
          onSignIn={async (provider) => { await desktopBridge.signInToCloud({ provider }); }} loadFolders={async (locationId, folderId) => (await desktopBridge.listCloudFolders({ locationId, folderId })).folders}
          onChooseCloud={async (locationId, folder) => {
            const made = await desktopBridge.connectCloudFolder({ locationId, folderId: folder.id, name: folder.name, contextId: addingFromStorage.id, sectionScope: addingFromStorage.scope });
            showToast(made.already ? `${folder.name} is already here` : `${folder.name} is connected. Nothing was copied or moved.`);
            await refreshProjectWorkSpace(addingFromStorage.id);
          }}
          onChoose={(locationId) => addPickedFolder(addingFromStorage, locationId)} onClose={() => setAddingFromStorage(null)} />
      ) : null}
      <ConfirmDialog
        open={folderToMap !== null}
        title="Use this folder?"
        consequence={`${folderToMap?.path ?? ''} is used on this computer from now on. Check that it holds the same files as the one on your colleague's computer.`}
        confirmLabel="Use this folder"
        onCancel={() => setFolderToMap(null)}
        onConfirm={() => {
          const { place, selectionToken, connectionId } = folderToMap!;
          setFolderToMap(null);
          void desktopBridge?.connectSource({ selectionToken, contextId: place.id, sectionScope: place.scope, scopeOwnership: 'organisation', mapsConnectionId: connectionId })
            .then(() => refreshSection(place))
            .catch(sayProblem);
        }}
      />

      {newProjectOpen && !desktopBridge ? <DesktopOnlyDialog title="New Project" app={{ link: `creativeworkos://open${pathOfRoute({ view: 'projects_browser' })}`, download: appDownload }} onClose={() => setNewProjectOpen(false)}
        text="A Project is a real folder, and a browser cannot make folders on your computer. Make it in the desktop app, and it shows here too." /> : null}
      <Dialog
        open={newProjectOpen && Boolean(desktopBridge)}
        title="New Project"
        description="A Project is a real folder. Your files stay in it."
        onClose={() => setNewProjectOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const folder = effectiveProjectFolder(projectLocation, storageOverview);
            const trimmed = newProjectNameOf(projectLocation, newProjectName);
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
          {desktopBridge ? (
            <ProjectLocationFields
              overview={storageOverview}
              value={projectLocation}
              projectName={newProjectName}
              nameField={(
                <TextField
                  label="Project name"
                  required
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                />
              )}
              busy={choosingFolder || newProjectSubmitting}
              onManageStorage={() => { setNewProjectOpen(false); setRoute({ view: 'org_settings', tab: 'connections' }); }}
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
                    // An answer for a choice that was changed meanwhile belongs nowhere.
                    setProjectLocation((prev) => (prev.mode === projectLocation.mode && prev.storage === projectLocation.storage ? { ...prev, folder: choice.folder } : prev));
                  })
                  .catch((err) => setNewProjectError(err instanceof Error ? err.message : 'The folder could not be opened. Try again.'))
                  .finally(() => setChoosingFolder(false));
              }}
            />
          ) : null}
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
                  Subgroup (optional)
                  <Select
                    aria-label="Subgroup (optional)"
                    value={newProjectSubsectionId}
                    onChange={(value: string) => setNewProjectSubsectionId(value)}
                    style={{ minWidth: 120 }}
                  >
                    <Select.Option value="">Direct in Group</Select.Option>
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
              disabled={newProjectSubmitting || choosingFolder || !newProjectNameOf(projectLocation, newProjectName) || !desktopBridge || effectiveProjectFolder(projectLocation, storageOverview)?.state !== 'connected'}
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
      <ExportDialog
        target={exportTarget}
        projects={browserProjects}
        sections={sections}
        subsections={subsections}
        orgName={orgName ?? 'Creative Work OS'}
        onOpenViewer={(snapshot, fileName) => setCwosViewer({ open: true, snapshot, fileName, loading: false, error: null })}
        onOpenViewerPicker={() => setCwosViewer({ open: true, snapshot: null, fileName: null, loading: false, error: null })}
        onClose={() => setExportTarget(null)}
      />
      <CwosExportViewer
        open={cwosViewer.open}
        snapshot={cwosViewer.snapshot}
        fileName={cwosViewer.fileName}
        loading={cwosViewer.loading}
        error={cwosViewer.error}
        onSelectFile={(file) => void inspectCwosFile(file)}
        onClose={() => setCwosViewer({ open: false, snapshot: null, fileName: null, loading: false, error: null })}
      />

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
          setRoute({ view: 'org_settings', tab: 'billing' });
        }}
      />
      {attaching ? (
        <AttachFromWorkspace projectName={projectNameOf} onClose={() => { attaching({ files: [], records: [] }); setAttaching(null); }}
          onAttach={(records, items) => {
            setAttaching(null);
            void (async () => {
              const files: ComposerFile[] = [], kept: ComposerRecord[] = [];
              for (const [index, record] of records.entries()) {
                const identity = items[index]!.physicalSourceIdentityId;
                const readable = record.kind === 'file_metadata' && identity && desktopBridge && askCapabilities?.accept.includes(`.${record.name.split('.').pop()?.toLowerCase()}`);
                // The desktop app reads the file itself. Anywhere else, or when it cannot, only its name and details go along, and the chip says so.
                const read = readable ? await desktopBridge.readSourceForAttachment({ sourceIdentityId: identity, contextId: record.projectId ?? orgId! }).catch(() => null) : null;
                if (read) files.push({ key: record.id, file: new File([new Uint8Array(read.bytes)], read.name) });
                else kept.push(record.kind === 'file_metadata' ? { ...record, about: `Name and details only · ${record.about}` } : record);
              }
              attaching({ files, records: kept });
            })();
          }} />
      ) : null}
    </div>
    </ReauthenticationProvider>
    </ComposerServicesContext.Provider>
    </FolderAccessProvider>
    </RecordToolsProvider>
    </PinContext.Provider>
    </LayoutContext.Provider>
    </OpenHelpContext.Provider>
  );
};
