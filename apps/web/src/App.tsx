import {
  ConversationThread,
  ConversationTurn,
  WorkspaceConversation
} from './WorkspaceConversation';
import { ConsolidatedNotice, Notifications } from './Notifications';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { InvitationLookupResponse, PostAuthBootstrapResponse } from '@cwos/api-contracts';
import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';
import {
  AuthEntryIntent,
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
  computeProjectWorkSpaceDashboardSummary,
  extractProjectIdFromDeepLink,
  sanitizeProtectedDeepLinkPath
} from '@cwos/domain';
import {
  AskSearchComposer,
  AppearanceMode,
  AuthEntryView,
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
  HomeDestination,
  HomeHub,
  InvitationAcceptanceView,
  LibraryView,
  MemberDetailsViewModel,
  MyWorkSection,
  NonHomeShell,
  OrgManagedConnectionItem,
  OrgSettingsConnectionsPanel,
  OrgSettingsGeneralPanel,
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
  SaveSyncStatus,
  StatusPill,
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
  clearBrowserOfflineDataOnSignOut,
  clearLocalUntitledNoteDraft,
  discardBrowserQuarantinedOp,
  getBrowserDeviceId,
  listBrowserDrafts,
  loadLocalUntitledNoteDraft,
  markBrowserConflictResolved,
  probeBrowserPersistenceDiagnostics,
  retryBrowserQuarantinedOpIfPermitted,
  saveBrowserDraftAndEnqueueOp,
  saveLocalUntitledNoteDraft,
  saveLocalWorkSpaceMetadataDraftAndQueueSync,
  setBrowserOfflineScope
} from './offline/indexedDbStore';

type PreHomeStage =
  | 'loading'
  | 'entry'
  | 'forgot_password'
  | 'reset_password'
  | 'identity_collision'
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
      'Use My Work to track Projects you are involved in, Boards, Tasks, Schedule, Meetings, and Pinned items. Completing guides is always optional.',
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
    id: 'storage_libraries',
    category: 'Files, Libraries & Storage',
    title: 'Customer-Controlled Storage & Physical Rights',
    summary:
      'Creative Work OS connects to existing customer-controlled storage (Google Drive, OneDrive/SharePoint, NAS) without duplicating authoritative creative files or bypassing provider permissions.'
  },
  {
    id: 'search_ai_evidence',
    category: 'Search & AI',
    title: 'Ask / Search Evidence & Privacy Boundaries',
    summary:
      'Ask / Search is private to your account, respects Project and provider permissions, covers supported accessible Creative Work OS records only (never external Gmail or Outlook mailboxes), and discloses incomplete coverage honestly.'
  }
];

function privateThreadHistory(scopes: Record<string, ConversationThread[]>): Record<string, ConversationThread[]> {
  return Object.fromEntries(Object.entries(scopes).map(([scope, list]) => [scope, list.map(thread => ({
    ...thread, turns: thread.turns.map(({ id, query }) => ({
      id, query, status: 'history' as const, askRequested: false, evidence: []
    }))
  }))]));
}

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
    callbackCode,
    callbackState,
    callbackError,
    deepLinkPath: sanitizeProtectedDeepLinkPath(pathCandidate),
    initialMode: modeParam
  };
}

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
  const [appearance, setAppearance] = useState<AppearanceMode>(() => {
    try {
      const saved = localStorage.getItem('cwos-appearance-preference');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // Optional preference
    }
    return 'system';
  });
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

  const [askOpen, setAskOpen] = useState(false);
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

  const searchGeneration = React.useRef(0);
  const knownAuthority = React.useRef('');
  const runSearchForTurn = useCallback(
    async (params: {
      targetScopeKey: string;
      threadId: string;
      turnId: string;
      query: string;
      projectId?: string;
      askRequested: boolean;
    }) => {
      const { targetScopeKey, threadId, turnId, query, projectId, askRequested } = params;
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

      const generation = searchGeneration.current;
      const controller = new AbortController();
      try {
        const result = await webApiClient.queryWorkspace(query, projectId, askRequested, controller.signal);
        if (generation !== searchGeneration.current) return;
        updateTurnInScope(targetScopeKey, threadId, turnId, (t) => ({
          ...t,
          askRequested,
          status: 'ready',
          answer: result.answer ?? t.answer,
          evidence: result.evidence,
          nasDefaultPolicy: result.nasDefaultPolicy ?? t.nasDefaultPolicy,
          errorMessage: undefined
        }));
      } catch (err) {
        if (generation !== searchGeneration.current) return;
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
      }
    },
    [isOffline, orgLifecycle, updateTurnInScope]
  );

  const submitQuery = (q: string) => {
    const targetScopeKey = getAskScopeKey(route);
    const projectId = route.view === 'project' ? route.projectId : undefined;
    const turnId = crypto.randomUUID();
    const newTurn: ConversationTurn = {
      id: turnId,
      query: q,
      askRequested: false,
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
    void runSearchForTurn({
      targetScopeKey,
      threadId: targetThreadId,
      turnId,
      query: q,
      projectId,
      askRequested: false
    });
  };
  const historyScope = React.useRef(crypto.randomUUID());
  const setRoute = (next: WorkspaceRoute) => {
    if (stage === 'workspace' && JSON.stringify(next) !== JSON.stringify(route)) {
      history.pushState({ workspace: historyScope.current, route: next }, '');
    } else if (stage !== 'workspace') {
      history.replaceState({ workspace: historyScope.current, route: next }, '');
    }
    setAskOpen(false); setDrawerOpen(false); setNotificationsOpen(false); updateRoute(next);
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
  const [newProjectIdemKey, setNewProjectIdemKey] = useState<string>(() => crypto.randomUUID());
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

  const DEFAULT_WS_PREFS: WorkSpaceViewPreferences = {
    showFolderCounts: true,
    sortBy: 'name',
    columnOrder: ['description', 'stage', 'progress', 'referenceNumber', 'application'],
    columnWidths: {},
    expandedFolderKeys: []
  };
  const [workSpaceEntries, setWorkSpaceEntries] = useState<WorkSpaceEntryItem[]>([]);
  const [workSpaceConnections, setWorkSpaceConnections] = useState<WorkSpaceConnectionSummary[]>([]);
  const [workSpaceApprovedStages, setWorkSpaceApprovedStages] = useState<WorkSpaceApprovedStage[]>([]);
  const [orgStageSettings, setOrgStageSettings] = useState<OrgStageConfigItem[]>([]);
  const [orgStageSettingsLoading, setOrgStageSettingsLoading] = useState(false);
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
  const [userPins, setUserPins] = useState<
    Array<{
      id: string;
      targetKind: string;
      targetId: string;
      projectId: string | null;
      labelSnapshot: string;
      status?: 'active' | 'unavailable';
    }>
  >([]);

  const refreshOrgSettingsData = useCallback(async () => {
    if (isOffline || (role !== 'admin' && role !== 'owner')) return;
    setOrgStageSettingsLoading(true);
    setOrgConnectionsLoading(true);
    try {
      const [stagesRes, connsRes] = await Promise.all([
        webApiClient.getOrgWorkSpaceStages(true),
        webApiClient.listConnectionsByScope('organisation')
      ]);
      setOrgStageSettings(stagesRes.stages);
      setWorkSpaceApprovedStages(
        stagesRes.stages
          .filter((s) => s.isActive)
          .map((s) => ({ id: s.id, label: s.label, sortOrder: s.sortOrder }))
      );
      setOrgManagedConnections(connsRes.connections);
    } catch {
      // Optional refresh failure leaves current panel state cleanly intact
    } finally {
      setOrgStageSettingsLoading(false);
      setOrgConnectionsLoading(false);
    }
  }, [isOffline, role]);

  useEffect(() => {
    if (stage === 'workspace' && route.view === 'org_settings') {
      void refreshOrgSettingsData();
    }
  }, [stage, route, refreshOrgSettingsData]);

  const openNewProjectDialog = useCallback(() => {
    setNewProjectName('');
    setNewProjectSectionId('');
    setNewProjectSubsectionId('');
    setNewProjectDraftId(crypto.randomUUID());
    setNewProjectIdemKey(crypto.randomUUID());
    setNewProjectError(null);
    setNewProjectSubmitting(false);
    setNewProjectOpen(true);
  }, []);

  const [savedDrafts, setSavedDrafts] = useState<BrowserDraftRecord[]>([]);
  const [syncConflicts, setSyncConflicts] = useState<BrowserConflictRecord[]>([]);
  const [quarantinedItems, setQuarantinedItems] = useState<BrowserQuarantineRecord[]>([]);
  const [persistenceDiag, setPersistenceDiag] = useState<BrowserPersistenceDiagnostics | null>(null);
  const [quarantineError, setQuarantineError] = useState<string | null>(null);
  const [, setSaveMessage] = useState<string | null>(null);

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
  const clearOpenTask = useCallback(() => setOpenTaskId(null), []);
  const taskStore = useMemo(() => createTaskLocalStore(desktopBridge), [desktopBridge]);
  const [overviewAttachDefaultByProj, setOverviewAttachDefaultByProj] = useState<
    Record<string, OverviewAttachmentDefaultDestination | null>
  >({});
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
    applyAppearanceTheme(appearance);
    try {
      localStorage.setItem('cwos-appearance-preference', appearance);
    } catch {
      // Optional preference
    }
  }, [appearance]);

  useEffect(() => {
    if (!accountIdState || !orgId || stage !== 'workspace') return;
    const storageKey = `cwos_ask_threads_v1:${accountIdState}:${orgId}`;
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, ConversationThread[]>;
        setThreadsByScope(privateThreadHistory(parsed));
      }
    } catch {
      // Optional personal history cache
    }
  }, [accountIdState, orgId, stage]);

  useEffect(() => {
    if (!accountIdState || !orgId || stage !== 'workspace') return;
    const storageKey = `cwos_ask_threads_v1:${accountIdState}:${orgId}`;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(privateThreadHistory(threadsByScope)));
    } catch {
      // Optional storage quota
    }
  }, [accountIdState, orgId, stage, threadsByScope]);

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
      const localState = await listBrowserDrafts();
      const pendingToPush = localState.pendingOps
        .filter((o) => (o.state === 'pending_local' || o.state === 'retryable_failure') && o.envelope)
        .map((o) => o.envelope!);

      if (!isOffline && pendingToPush.length > 0 && localState.pendingOps[0]) {
        const first = localState.pendingOps[0]!;
        const pushResp = await webApiClient.syncPush({
          deviceId: first.envelope?.deviceId ?? getBrowserDeviceId(),
          orgId: first.orgId,
          operations: pendingToPush
        });
        await applyBrowserSyncPushResults({ results: pushResp.results });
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
          setProjects((prev) => prev.filter((p) => p.id !== projectId));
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
      void webApiClient
        .listUserPins()
        .then((res) => setUserPins(res.pins))
        .catch(() => undefined);
    }
  }, [accountIdState, orgId, stage, isOffline]);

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
            userPins.filter((p) => p.targetKind === 'source_inclusion').map((p) => p.targetId)
          );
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
              stage: e.stage ?? null,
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
          setProjects((prev) => prev.filter((p) => p.id !== route.projectId));
        }
      });
    }
    if (route.destination === 'team') {
      void refreshProjectTeam(route.projectId);
    } else if (route.destination === 'work_space' || route.dashboardOpen) {
      void refreshProjectWorkSpace(route.projectId);
    }
  }, [stage, route, isOffline, refreshProjectTeam, refreshProjectWorkSpace]);

  useEffect(() => {
    if (stage === 'workspace' && orgId && !isOffline) {
      void syncWorkspaceState();
    }
  }, [isOffline, orgId, stage, syncWorkspaceState]);

  const routeToAuthorizedWorkspace = useCallback(
    (data: PostAuthBootstrapResponse, deepLinkOverride?: string | null) => {
      const m = data.activeMembership;
      if (m) {
        knownAuthority.current = [m.membershipId, m.activationGeneration, m.role, m.authorizationEpoch].join('/');
        setOrgId(m.orgId);
        setOrgName(m.orgName);
        setOrgLogoUrl(m.orgLogoUrl ?? null);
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
        } else if (targetPath.startsWith('/my-work')) {
          const sectionMatch = /^\/my-work\/(my_projects|boards|tasks|schedule|meetings|pinned)/i.exec(targetPath);
          setOpenTaskId(/^\/my-work\/tasks\/([0-9a-f-]{36})$/i.exec(targetPath)?.[1] ?? null);
          setRoute({
            view: 'my_work',
            section: (sectionMatch?.[1]?.toLowerCase() as MyWorkSection) ?? 'my_projects'
          });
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
        .then((res) =>
          setProjects(
            res.projects.map((p) => ({
              ...p,
              id: p.projectId,
              lifecycle: (p.lifecycle as ProjectLifecycleState) ?? 'active',
              syncState: 'server_accepted'
            }))
          )
        )
        .catch(() => undefined);

      routeToAuthorizedWorkspace(data);
    },
    [pendingInviteToken, routeToAuthorizedWorkspace]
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
        if (knownAuthority.current && knownAuthority.current !== authority) {
          searchGeneration.current++;
          setThreadsByScope(privateThreadHistory);
          setProjects([]);
          setConsolidatedNotices(null);
        }
        knownAuthority.current = authority;
        setRole(m.role);
        setIsPrimaryOwner(m.isPrimaryOwner);
        setOrgLifecycle(m.orgLifecycle);
        setProfileProviderIdentity(data.account.providerIdentity ?? null);
        const hint = loadOfflineSessionHint();
        if (hint?.membershipId === m.membershipId) {
          saveOfflineSessionHint({
            ...hint,
            orgName: m.orgName,
            orgLogoUrl: m.orgLogoUrl ?? null,
            role: m.role,
            isPrimaryOwner: m.isPrimaryOwner,
            orgLifecycle: m.orgLifecycle,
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
          })
          .catch(() => undefined);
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
  }, [stage, isOffline, membershipId, desktopBridge, resetSession]);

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
    if (!notificationsOpen) return;
    const trigger = document.querySelector<HTMLElement>('[data-testid="global-notifications-button"]');
    panel.current?.querySelector('button')?.focus();
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotificationsOpen(false);
        trigger?.focus();
      }
    };
    const outside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!panel.current?.contains(target) && !target?.closest('[data-testid="global-notifications-button"]')) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('keydown', escape); document.addEventListener('pointerdown', outside);
    return () => { document.removeEventListener('keydown', escape); document.removeEventListener('pointerdown', outside); };
  }, [notificationsOpen]);

  // Authoritative Pre-Home bootstrap on initial mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // 1. Complete web PKCE callback if returning from Auth0 redirect
        if (initialIntent.callbackError) {
          sessionStorage.removeItem(PKCE_STORAGE_KEY);
          window.history.replaceState(null, '', '/');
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
            exchangePromise = webApiClient
              .completePkceCallback({
                code: initialIntent.callbackCode,
                codeVerifier: saved.codeVerifier,
                redirectUri: saved.redirectUri,
                mode: saved.mode,
                deepLinkPath: saved.deepLinkPath ?? undefined,
                termsAccepted: saved.mode === 'signup' ? true : undefined,
                privacyAcknowledged: saved.mode === 'signup' ? true : undefined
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
      if (accountIdState && orgId) {
        try {
          sessionStorage.removeItem(`cwos_ask_threads_v1:${accountIdState}:${orgId}`);
        } catch {
          // Ignore storage error
        }
      }
    } finally {
      setBootstrap(null);
      setAccountIdState(null);
      setOrgId(null);
      setOrgName(null);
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
      setAskOpen(false);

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
      } catch {
        // Keep existing cached entries offline/restricted
      }
    },
    [isOffline]
  );

  const refreshProjectOverview = useCallback(
    async (projectId: string) => {
      setUntitledNoteDraft(loadLocalUntitledNoteDraft(projectId));
      if (isOffline) return;
      try {
        const [overviewRes, docsRes, connRes, docPrefsRes] = await Promise.all([
          webApiClient.getProjectOverview(projectId),
          webApiClient.getProjectDocuments(projectId, false).catch(() => ({ entries: [], connections: [] })),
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
      } catch {
        // Offline or restricted — keep local cache intact
      }
    },
    [isOffline]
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
      } catch {
        // Keep last-known cached state offline
      }
    },
    [isOffline]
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
      } catch {
        // Keep last-known cached state offline
      }
    },
    [isOffline]
  );

  const refreshContactsDirectory = useCallback(async () => {
    if (isOffline) return;
    try {
      const [activeP, archP, activeC, archC] = await Promise.all([
        webApiClient.listContactPeople('active'),
        webApiClient.listContactPeople('archived'),
        webApiClient.listContactCompanies('active'),
        webApiClient.listContactCompanies('archived')
      ]);
      setContactPeople(activeP.people);
      setArchivedContactPeople(archP.people);
      setContactCompanies(activeC.companies);
      setArchivedContactCompanies(archC.companies);
    } catch {
      // Keep last-known contacts state offline
    }
  }, [isOffline]);

  const refreshProjectContacts = useCallback(
    async (projectId: string) => {
      if (isOffline) return;
      try {
        const [projRes] = await Promise.all([
          webApiClient.listProjectContacts(projectId),
          refreshContactsDirectory()
        ]);
        setProjectContactsByProj((prev) => ({ ...prev, [projectId]: projRes }));
      } catch {
        // Keep last-known state
      }
    },
    [isOffline, refreshContactsDirectory]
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
        />
        {quarantineNotice}
      </>
    ) : null;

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
  if (stage !== 'workspace') {
    return (
      <PreHomeShell isOffline={isOffline}>
        {stage === 'loading' ? (
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Checking session...
          </p>
        ) : stage === 'entry' ? (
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="org-pending-deletion-recovery">
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Organisation pending deletion</h1>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              {orgName ?? 'This Organisation'} is scheduled for deletion. Normal workspace collaboration is suspended; only the Primary Owner can access recovery and Organisation export controls.
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button variant="secondary" onClick={() => void handleSignOut()}>
                Sign out
              </Button>
            </div>
          </div>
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
      </PreHomeShell>
    );
  }

  const handleNavigateHomeDest = (dest: HomeDestination) => {
    setAskOpen(false);
    switch (dest) {
      case 'my_work':
        setRoute({ view: 'my_work', section: 'my_projects' });
        break;
      case 'projects':
        setRoute({ view: 'projects_browser' });
        break;
      case 'library':
        setRoute({ view: 'library' });
        break;
      case 'people':
        setRoute({ view: 'people' });
        break;
      case 'contacts':
        setRoute({ view: 'contacts' });
        break;
      case 'org_settings':
        setRoute({ view: 'org_settings', tab: 'general' });
        break;
    }
  };

  const activeTopNav =
    route.view === 'home'
      ? 'home'
      : route.view === 'my_work' || (route.view === 'project' && route.origin === 'my_work')
        ? 'my_work'
        : route.view === 'projects_browser' || route.view === 'project'
          ? 'projects'
          : route.view === 'library'
            ? 'library'
            : undefined;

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
      onBack={() => setAskOpen(false)}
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
      onOpenTask={openTask}
      onOpenProjectSource={(targetProjectId) => {
        if (!projects.some((p) => p.id === targetProjectId)) {
          setDeepLinkMessage('This item is unavailable or you no longer have access.');
          setStage('deep_link_unavailable');
          return;
        }
        setRoute({
          view: 'project',
          origin: 'projects',
          projectId: targetProjectId,
          destination: 'work_space',
          dashboardOpen: false
        });
      }}
    />
  );

  const handleOpenNotificationTarget = (notice: ConsolidatedNotice) => {
    setNotificationsOpen(false);
    if (notice.targetKind === 'task' && notice.targetId) {
      openTask(notice.targetId, notice.projectId);
      return;
    }
    if (notice.targetKind === 'my_work_tasks') {
      setRoute({ view: 'my_work', section: 'tasks' });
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

  const openPersonalProject = (projectId: string) => setRoute({
    view: 'project', projectId, origin: 'my_work', destination: 'work_space', dashboardOpen: false
  });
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
        gap: '8px'
      }}
    >
      <strong>{quarantinedItems.length} offline edit(s) held in isolated quarantine</strong>
      {quarantinedItems.map((q) => (
        <div key={q.opId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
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
        <span data-testid="quarantine-error-msg" style={{ color: 'var(--cw-text-danger, #b91c1c)' }}>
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
              projects={projects}
              sections={sections}
              subsections={subsections}
              canCreateProject={false}
              canManageHierarchy={false}
              readOnlyOrg={orgLifecycle === 'restricted'}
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
              onArchiveProject={(projectId) =>
                webApiClient
                  .archiveProject(projectId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Archive failed');
                  })
              }
              onTrashProject={(projectId) =>
                webApiClient
                  .trashProject(projectId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Delete failed');
                  })
              }
            />
          );
        }
        if (route.section === 'pinned') {
          return (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
              <h1 style={{ margin: 0, fontSize: '20px' }}>Pinned</h1>
              {userPins.length === 0 ? (
                <ContextualState
                  kind="empty"
                  title="Starts empty"
                  message="Pin Projects, Notes, Tasks, Work Space files, or real folders for quick personal access."
                />
              ) : (
                <div
                  data-testid="my-work-pinned-list"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-lg)',
                    background: 'var(--cw-bg-surface)'
                  }}
                >
                  {userPins.map((pin) => (
                    <div
                      key={pin.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '10px 12px',
                        borderBottom: '1px solid var(--cw-border-subtle)'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (pin.projectId) {
                            setRoute({
                              view: 'project',
                              origin: 'my_work',
                              projectId: pin.projectId,
                              destination: pin.targetKind === 'source_inclusion' ? 'work_space' : 'work_space',
                              dashboardOpen: false
                            });
                          }
                        }}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          textAlign: 'left',
                          font: 'inherit',
                          fontWeight: 500,
                          color: 'var(--cw-text-primary)',
                          cursor: pin.projectId ? 'pointer' : 'default'
                        }}
                      >
                        {pin.labelSnapshot}
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                          {pin.targetKind === 'source_inclusion' ? 'Work Space' : pin.targetKind}
                        </span>
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {pin.status === 'unavailable' ? (
                          <StatusPill tone="warning">Unavailable</StatusPill>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void webApiClient
                              .removeUserPin(pin.targetKind, pin.targetId)
                              .then(() =>
                                setUserPins((prev) => prev.filter((item) => item.id !== pin.id))
                              )
                          }
                        >
                          Unpin
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        }
        if (route.section === 'tasks') {
          return renderTasks('my_work');
        }
        return (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <h1 style={{ margin: 0, fontSize: '20px' }}>
              {route.section === 'boards'
                ? 'Boards'
                : route.section === 'schedule'
                  ? 'Schedule'
                  : 'Meetings'}
            </h1>
            <ContextualState kind="empty" title="Starts empty" message="Your work will appear here." />
          </section>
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
              projects={projects}
              sections={sections}
              subsections={subsections}
              lifecycleFilter={projectsLifecycleFilter}
              onChangeLifecycleFilter={setProjectsLifecycleFilter}
              canCreateProject={orgLifecycle !== 'restricted'}
              canManageHierarchy={(role === 'admin' || role === 'owner') && !isOffline}
              readOnlyOrg={orgLifecycle === 'restricted' || isOffline}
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
              onArchiveProject={(projectId) =>
                webApiClient
                  .archiveProject(projectId)
                  .then(() => syncWorkspaceState())
                  .catch((err) => {
                    setProjectActionError(err instanceof Error ? err.message : 'Unable to archive Project');
                  })
              }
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
            dashboardContent={askOpen ? conversation : null}
          >
            {isArchivedProject ? (
              <div
                data-testid="project-archived-banner"
                style={{
                  marginBottom: '12px',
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
                onOpenStageSettings={
                  role === 'admin' || role === 'owner'
                    ? () => setRoute({ view: 'org_settings', tab: 'general' })
                    : undefined
                }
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
                  try {
                    if (entry.pinned) {
                      await webApiClient.removeUserPin('source_inclusion', entry.inclusionId);
                    } else {
                      await webApiClient.setUserPin({
                        targetKind: 'source_inclusion',
                        targetId: entry.inclusionId,
                        projectId: proj.id
                      });
                    }
                    const pinsRes = await webApiClient.listUserPins().catch(() => null);
                    if (pinsRes) setUserPins(pinsRes.pins);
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
                    if (desktopBridge) {
                      await desktopBridge.updateSourceMetadata({
                        inclusionId: entry.inclusionId,
                        contextId: proj.id,
                        ...patch,
                        expectedRevision: entry.rowRevision,
                        baseFieldRevisions: entry.fieldRevisions
                      });
                    }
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
                      await webApiClient.updateInclusionMetadata(entry.inclusionId, {
                        ...patch,
                        expectedRevision: entry.rowRevision,
                        baseFieldRevisions: entry.fieldRevisions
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
                  await refreshProjectWorkSpace(proj.id);
                }}
              />
            ) : route.destination === 'project_library' ? (
              <LibraryView
                scope="project_library"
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
                onMoveOrCopyEntry={async ({ operation, entry, destinationConnectionId, targetName, collisionPolicy, confirmReplace }) => {
                  if (!desktopBridge) return;
                  const prepared = await desktopBridge.prepareFileAction({
                    operation,
                    sourceIdentityId: entry.physicalIdentityId,
                    destinationConnectionId,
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
            ) : route.destination === 'contacts' ? (
              <ProjectContactsWorkspace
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
                title={route.destination.replace(/_/g, ' ')}
                message="Project destination active; module workflows follow in subsequent build phases."
              />
            )}
          </ProjectShell>
        );
      }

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
              <OrgSettingsGeneralPanel
                orgName={orgName ?? ''}
                orgLifecycle={orgLifecycle}
                isOffline={isOffline}
                stages={orgStageSettings}
                loading={orgStageSettingsLoading}
                onSaveStages={async (stagesToSave) => {
                  const updated = await webApiClient.updateOrgWorkSpaceStages(stagesToSave);
                  setOrgStageSettings(updated.stages);
                  setWorkSpaceApprovedStages(
                    updated.stages
                      .filter((s) => s.isActive)
                      .map((s) => ({ id: s.id, label: s.label, sortOrder: s.sortOrder }))
                  );
                }}
              />
            ) : safeTab === 'connections' ? (
              <OrgSettingsConnectionsPanel
                orgLifecycle={orgLifecycle}
                isOffline={isOffline}
                connections={orgManagedConnections}
                loading={orgConnectionsLoading}
                onAuthorizeConnection={async (connectionId, providerAccountRef) => {
                  await webApiClient.authorizeCloudConnection(connectionId, providerAccountRef);
                  await refreshOrgSettingsData();
                }}
                onReconnectConnection={async (connectionId) => {
                  await webApiClient.reconnectSourceConnection(connectionId);
                  await refreshOrgSettingsData();
                }}
                onDisconnectConnection={async (connectionId) => {
                  await webApiClient.disconnectSourceConnection(connectionId);
                  await refreshOrgSettingsData();
                }}
              />
            ) : (
              <ContextualState
                kind="empty"
                title={
                  safeTab === 'billing'
                    ? 'Subscription & Billing'
                    : `Organisation Management (${isPrimaryOwner ? 'Primary Owner' : 'Owners only'})`
                }
                message={
                  safeTab === 'billing'
                    ? '30-day full trial · Active Member bands 1 / 5 / 10 / 20 / 21–50 · 51+ Contact us (PROD-BILL-50).'
                    : 'Governance and Organisation settings unlock in subsequent phases.'
                }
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
            <h1 style={{ margin: 0, fontSize: '20px' }}>Profile</h1>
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
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <strong style={{ fontSize: '14px' }}>Appearance</strong>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {(['light', 'dark', 'system'] as const).map((mode) => (
                      <Button
                        key={mode}
                        variant={appearance === mode ? 'primary' : 'secondary'}
                        onClick={() => setAppearance(mode)}
                      >
                        {mode === 'system' ? 'System Default' : mode[0]!.toUpperCase() + mode.slice(1)}
                      </Button>
                    ))}
                  </div>
                </div>
                <div
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-lg)',
                    padding: 'var(--cw-space-4)',
                    background: 'var(--cw-bg-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  <strong style={{ fontSize: '14px' }}>Notifications</strong>
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                    In-app notifications are managed globally from the Notifications bell. Mandatory account security, ownership governance, and subscription restrictions remain active even if optional notification delivery controls are customised in later phases.
                  </p>
                </div>
                {persistenceDiag ? (
                  <ContextualState
                    kind="partial"
                    title="Platform Offline Persistence Status"
                    message={`IndexedDB supported: ${String(persistenceDiag.indexedDbSupported)} · Persisted grant: ${String(persistenceDiag.persistedGrant)}. ${persistenceDiag.limitationNote}`}
                  />
                ) : null}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-lg)',
                    padding: 'var(--cw-space-5)',
                    background: 'var(--cw-bg-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    fontSize: '14px'
                  }}
                >
                  <strong style={{ fontSize: '15px' }}>Canonical Verified Email & Identity</strong>
                  <div>{userEmail} · Verified (visible to active Organisation Members)</div>
                  <div>
                    <strong>Current Organisation Role:</strong>{' '}
                    {role === 'owner' ? (isPrimaryOwner ? 'Primary Owner' : 'Owner') : role === 'admin' ? 'Admin' : 'Member'}
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    Sign-in is identity verification only and never grants email or storage access. Full Change Email, sign-in method linking, Connected Services, Active Sessions, and Export My Data panels follow in their dedicated Account & Security phase.
                  </p>
                </div>

                {orgId ? (
                  <div
                    style={{
                      border: '1px solid var(--cw-status-danger-border)',
                      borderRadius: 'var(--cw-radius-lg)',
                      padding: 'var(--cw-space-5)',
                      background: 'var(--cw-bg-surface)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <strong style={{ fontSize: '15px' }}>Organisation Membership Exit</strong>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      Leaving <strong>{orgName}</strong> ends only your active membership in this Organisation while keeping your Creative Work OS account and shared records intact.
                    </p>
                    {leaveOrgError ? (
                      <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
                        {leaveOrgError}
                      </div>
                    ) : null}
                    <div>
                      <Button
                        variant="danger"
                        data-testid="leave-organisation-btn"
                        disabled={isOffline}
                        onClick={() => {
                          setLeaveOrgError(null);
                          setLeaveOrgConfirmOpen(true);
                        }}
                      >
                        Leave {orgName}
                      </Button>
                    </div>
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
                        if (accountIdState && orgId) {
                          try {
                            sessionStorage.removeItem(`cwos_ask_threads_v1:${accountIdState}:${orgId}`);
                          } catch {
                            // Ignore storage error
                          }
                        }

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
        const visibleTopics = HELP_GUIDE_TOPICS.filter((topic) => {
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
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
            title="Library"
            orgRole={role}
            orgLifecycle={orgLifecycle}
            isOffline={isOffline}
            entries={orgLibraryEntries}
            connections={orgLibraryConnections}
            preferences={orgLibraryPrefs}
            editableProjects={editableProjOptions}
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
            onMoveOrCopyEntry={async ({ operation, entry, destinationConnectionId, targetName, collisionPolicy, confirmReplace }) => {
              if (!desktopBridge) return;
              const prepared = await desktopBridge.prepareFileAction({
                operation,
                sourceIdentityId: entry.physicalIdentityId,
                destinationConnectionId,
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

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <GlobalHeader
        orgName={orgName ?? ''}
        orgLogoUrl={orgLogoUrl ?? bootstrap?.activeMembership?.orgLogoUrl ?? (isOffline && !desktopBridge ? loadOfflineSessionHint()?.orgLogoUrl : null)}
        userAvatarUrl={myProfile?.avatarUrl}
        showPersistentTopNav={route.view !== 'home'}
        activeTopNav={activeTopNav}
        onNavigateTopNav={(dest) => {
          setAskOpen(false);
          if (dest === 'home') setRoute({ view: 'home' });
          if (dest === 'my_work') setRoute({ view: 'my_work', section: 'my_projects' });
          if (dest === 'projects') setRoute({ view: 'projects_browser' });
          if (dest === 'library') setRoute({ view: 'library' });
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
        onOpenHelp={() => setRoute({ view: 'help' })}
        onSignOut={() => void handleSignOut()}
        onToggleMobileSidebar={toggleSidebar}
      />

      {notificationsOpen && (
        <div className="cw-panel" ref={panel} role="dialog" aria-label="Notifications">
          {notificationList(true)}
        </div>
      )}

      {route.view === 'home' ? (
        askOpen ? (
          <main
            style={{
              maxWidth: '960px',
              width: '100%',
              margin: '0 auto',
              padding: 'var(--cw-space-6)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--cw-space-4)'
            }}
          >
            {conversation}
            <AskSearchComposer variant="home" onSubmitQuery={submitQuery} />
          </main>
        ) : (
          <HomeHub
            role={role}
            orgLifecycle={orgLifecycle}
            recentThreadTitle={scopeThreads[0]?.title ?? null}
            onResumeRecent={
              scopeThreads[0]
                ? () => {
                    setActiveThreadIdByScope((prev) => ({ ...prev, home: scopeThreads[0]!.id }));
                    setAskOpen(true);
                  }
                : undefined
            }
            onNavigate={handleNavigateHomeDest}
            onReviewSubscription={() => setRoute({ view: 'org_settings', tab: 'billing' })}
            onSubmitAskSearch={submitQuery}
          />
        )
      ) : (
        <NonHomeShell
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          mobile={mobile}
          composerPlaceholder={route.view === 'project' ? 'Ask or search this Project.' : undefined}
          activeSidebarSection={route.view === 'my_work' ? route.section : route.view === 'project' && route.origin === 'my_work' ? 'my_projects' : null}
          onSelectSidebarSection={(section) => {
            setAskOpen(false);
            setRoute({ view: 'my_work', section });
          }}
          myProjectsHierarchy={buildMyProjectsHierarchy()}
          selectedProjectId={route.view === 'project' && route.origin === 'my_work' ? route.projectId : null}
          onSelectProject={openPersonalProject}
          orgLifecycle={orgLifecycle}
          role={role}
          onReviewSubscription={() => setRoute({ view: 'org_settings', tab: 'billing' })}
          hideBottomAskSearch={route.view === 'project' && route.dashboardOpen}
          onSubmitAskSearch={submitQuery}
        >
          {renderMainNonHomeContent()}
        </NonHomeShell>
      )}

      <Dialog
        open={newProjectOpen}
        title="New Project"
        description="Only Project Name is required; storage connections and Team access remain optional."
        onClose={() => setNewProjectOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newProjectName.trim() || orgLifecycle === 'restricted' || newProjectSubmitting) return;
            const trimmed = newProjectName.trim();
            const chosenSection = newProjectSectionId || null;
            const chosenSubsection = chosenSection && newProjectSubsectionId ? newProjectSubsectionId : null;
            setNewProjectSubmitting(true);
            setNewProjectError(null);
            void (async () => {
              let id: string = newProjectDraftId;
              let syncState = 'server_accepted';
              try {
                if (desktopBridge) {
                  await desktopBridge.saveLocalDraftAndEnqueueOp({
                    recordKind: 'project',
                    recordId: id,
                    orgId: orgId ?? '11111111-1111-4111-8111-111111111111',
                    projectId: id,
                    title: trimmed,
                    content: '',
                    sectionId: chosenSection,
                    subsectionId: chosenSubsection,
                    baseRevision: 0,
                    dependsOn: []
                  });
                  syncState = 'pending_local';
                } else if (isOffline) {
                  await saveBrowserDraftAndEnqueueOp({
                    id,
                    projectId: id,
                    recordKind: 'project',
                    title: trimmed,
                    content: '',
                    sectionId: chosenSection,
                    subsectionId: chosenSubsection,
                    rowRevision: 0
                  });
                  syncState = 'pending_local';
                  setSaveMessage('Project saved locally (Browser IndexedDB pending sync)');
                } else {
                  try {
                    const created = await webApiClient.createProject({
                      idempotencyKey: newProjectIdemKey,
                      projectId: id,
                      name: trimmed,
                      ...(chosenSection ? { sectionId: chosenSection } : {}),
                      ...(chosenSubsection ? { subsectionId: chosenSubsection } : {})
                    });
                    id = created.projectId;
                  } catch (err) {
                    if (!(err instanceof ApiClientError)) {
                      await saveBrowserDraftAndEnqueueOp({
                        id,
                        projectId: id,
                        recordKind: 'project',
                        title: trimmed,
                        content: '',
                        sectionId: chosenSection,
                        subsectionId: chosenSubsection,
                        rowRevision: 0
                      });
                      syncState = 'pending_local';
                      setSaveMessage('Project saved locally (Browser IndexedDB pending sync)');
                    } else {
                      setNewProjectError(err.message);
                      return;
                    }
                  }
                }
                setProjects((prev) => [
                  {
                    id,
                    name: trimmed,
                    personallyInvolved: true,
                    sectionId: chosenSection,
                    subsectionId: chosenSubsection,
                    lifecycle: 'active',
                    effectiveAccess: 'full',
                    rowRevision: syncState === 'pending_local' ? 0 : 1,
                    hierarchyRevision: 1,
                    syncState
                  },
                  ...prev.filter((existing) => existing.id !== id)
                ]);
                setNewProjectName('');
                setNewProjectSectionId('');
                setNewProjectSubsectionId('');
                setNewProjectDraftId(crypto.randomUUID());
                setNewProjectIdemKey(crypto.randomUUID());
                setNewProjectOpen(false);
                setRoute({
                  view: 'project',
                  origin: 'projects',
                  projectId: id,
                  destination: 'work_space',
                  dashboardOpen: false
                });
              } finally {
                setNewProjectSubmitting(false);
              }
            })();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          {newProjectError ? (
            <div
              role="alert"
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--cw-radius-sm)',
                background: 'var(--cw-status-danger-bg)',
                border: '1px solid var(--cw-status-danger-border)',
                color: 'var(--cw-status-danger-text)',
                fontSize: '12px'
              }}
            >
              {newProjectError}
            </div>
          ) : null}
          <TextField
            label="Project name"
            required
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
          />
          {sections.length > 0 ? (
            <>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 500 }}>
                Section (optional)
                <select
                  aria-label="Section (optional)"
                  value={newProjectSectionId}
                  onChange={(e) => {
                    setNewProjectSectionId(e.target.value);
                    setNewProjectSubsectionId('');
                  }}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--cw-radius-md)',
                    border: '1px solid var(--cw-border-strong)',
                    background: 'var(--cw-bg-surface)',
                    color: 'var(--cw-text-primary)'
                  }}
                >
                  <option value="">Ungrouped</option>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              {newProjectSectionId &&
              subsections.some((sub) => sub.sectionId === newProjectSectionId) ? (
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 500 }}>
                  Subsection (optional)
                  <select
                    aria-label="Subsection (optional)"
                    value={newProjectSubsectionId}
                    onChange={(e) => setNewProjectSubsectionId(e.target.value)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--cw-radius-md)',
                      border: '1px solid var(--cw-border-strong)',
                      background: 'var(--cw-bg-surface)',
                      color: 'var(--cw-text-primary)'
                    }}
                  >
                    <option value="">Direct in Section</option>
                    {subsections
                      .filter((sub) => sub.sectionId === newProjectSectionId)
                      .map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                  </select>
                </label>
              ) : null}
            </>
          ) : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="secondary" onClick={() => setNewProjectOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              data-testid="confirm-new-project"
              disabled={newProjectSubmitting || !newProjectName.trim()}
            >
              {newProjectSubmitting ? 'Creating…' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Dialog>


    </div>
  );
};
