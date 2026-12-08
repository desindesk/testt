import { WorkspaceConversation } from './WorkspaceConversation';
import { Notifications } from './Notifications';
import React, { useCallback, useEffect, useState } from 'react';
import type { InvitationLookupResponse, PostAuthBootstrapResponse } from '@cwos/api-contracts';
import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';
import {
  AuthEntryIntent,
  AuthEntryMethod,
  OrganisationLifecycle,
  OrganisationRole,
  extractProjectIdFromDeepLink,
  sanitizeProtectedDeepLinkPath
} from '@cwos/domain';
import {
  AskSearchComposer,
  HierarchyTree,
  AppearanceMode,
  AuthEntryView,
  Button,
  ConfirmDialog,
  ContextualState,
  CreateOrganisationView,
  Dialog,
  EmailVerificationView,
  GlobalHeader,
  HierarchyNode,
  HomeDestination,
  HomeHub,
  InvitationAcceptanceView,
  MemberDetailsViewModel,
  MyWorkSection,
  NonHomeShell,
  PasswordRecoveryView,
  PeopleWorkspace,
  PreHomePendingInviteItem,
  PreHomeShell,
  ProjectDestination,
  ProjectShell,
  StatusPill,
  StructuredFormWrapper,
  Tabs,
  TextField,
  applyAppearanceTheme
} from '@cwos/ui';
import { ApiClientError, EstablishSessionApiResponse, webApiClient } from './api/client';
import {
  BrowserConflictRecord,
  BrowserDraftRecord,
  BrowserPersistenceDiagnostics,
  BrowserQuarantineRecord,
  applyBrowserBootstrapSnapshot,
  applyBrowserSyncPushResults,
  clearBrowserOfflineDataOnSignOut,
  discardBrowserQuarantinedOp,
  getBrowserDeviceId,
  listBrowserDrafts,
  markBrowserConflictResolved,
  probeBrowserPersistenceDiagnostics,
  retryBrowserQuarantinedOpIfPermitted,
  saveBrowserDraftAndEnqueueOp,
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
  membershipId: string;
  role: OrganisationRole;
  isPrimaryOwner: boolean;
  orgLifecycle: OrganisationLifecycle;
  activationGeneration: number;
  canonicalEmail: string;
  displayName: string;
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
    if (!parsed.accountId || !parsed.orgId || Date.parse(parsed.leaseExpiresAt) <= Date.now()) {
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
  const [appearance, setAppearance] = useState<AppearanceMode>('system');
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
  const [consolidatedNotices, setConsolidatedNotices] = useState<
    Awaited<ReturnType<typeof webApiClient.listConsolidatedNotifications>>['notifications'] | null>(null);
  const unreadCount = consolidatedNotices?.filter(n => !n.readAt).length ?? 0;
  const panel = React.useRef<HTMLDivElement>(null);
  const [myProfile, setMyProfile] = useState<MemberDetailsViewModel | null>(null);
  const [profileName, setProfileName] = useState('');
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

  const [askQuery, setAskQuery] = useState<string | null>(null);
  const [threads, setThreads] = useState<Record<string, string[][]>>({});
  const [threadIndex, setThreadIndex] = useState(0);
  const routeKey = JSON.stringify(route);
  const scopeThreads = threads[routeKey] ?? [];
  const questions = scopeThreads[threadIndex] ?? [];
  const submitQuery = (q: string) => {
    const index = askQuery === null ? scopeThreads.length : threadIndex;
    setThreads(prev => {
      const list = [...(prev[routeKey] ?? [])];
      list[index] = [...(list[index] ?? []), q];
      return { ...prev, [routeKey]: list };
    });
    setThreadIndex(index);
    setAskQuery(q);
  };
  const historyScope = React.useRef(crypto.randomUUID());
  const setRoute = (next: WorkspaceRoute) => {
    if (stage === 'workspace' && JSON.stringify(next) !== routeKey) {
      history.pushState({ workspace: historyScope.current, route: next }, '');
    } else if (stage !== 'workspace') {
      history.replaceState({ workspace: historyScope.current, route: next }, '');
    }
    setAskQuery(null); setDrawerOpen(false); setNotificationsOpen(false); updateRoute(next);
  };
  useEffect(() => {
    if (stage !== 'workspace') return;
    const back = (e: PopStateEvent) => {
      setAskQuery(null); setDrawerOpen(false); setNotificationsOpen(false);
      updateRoute(e.state?.workspace === historyScope.current ? e.state.route : { view: 'home' });
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [stage]);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectSectionId, setNewProjectSectionId] = useState('');
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [sections, setSections] = useState<HierarchySectionItem[]>([]);
  const [subsections, setSubsections] = useState<HierarchySubsectionItem[]>([]);
  const [newSectionName, setNewSectionName] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteRevision, setEditingNoteRevision] = useState(0);
  const [savedDrafts, setSavedDrafts] = useState<BrowserDraftRecord[]>([]);
  const [syncConflicts, setSyncConflicts] = useState<BrowserConflictRecord[]>([]);
  const [quarantinedItems, setQuarantinedItems] = useState<BrowserQuarantineRecord[]>([]);
  const [persistenceDiag, setPersistenceDiag] = useState<BrowserPersistenceDiagnostics | null>(null);
  const [quarantineError, setQuarantineError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    applyAppearanceTheme(appearance);
  }, [appearance]);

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
      const cachedProjects = state.records
        .filter((r) => r.recordKind === 'project')
        .map((r) => ({
          id: r.id,
          name: r.title,
          sectionId: r.sectionId ?? null,
          subsectionId: r.subsectionId ?? null,
          rowRevision: r.rowRevision,
          personallyInvolved: r.personallyInvolved || r.isProvisionalCreator,
          effectiveAccess: r.effectiveAccess ?? 'full',
          syncState: r.syncState
        }));
      if (cachedProjects.length > 0) {
        setProjects((prev) => {
          const byId = new Map(prev.map((p) => [p.id, p]));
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
  }, []);

  const syncWorkspaceState = useCallback(async () => {
    if (desktopBridge) {
      await desktopBridge
        .listLocalHierarchy()
        .then((h) => {
          setSections(h.sections);
          setSubsections(h.subsections);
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
          snap.projects
            .filter((p) => p.lifecycle === 'active')
            .map((p) => ({
              id: p.id,
              name: p.name,
              sectionId: p.sectionId ?? null,
              subsectionId: p.subsectionId ?? null,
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

  useEffect(() => {
    if (stage === 'workspace' && orgId && !isOffline) {
      void syncWorkspaceState();
    }
  }, [isOffline, orgId, stage, syncWorkspaceState]);

  const routeToAuthorizedWorkspace = useCallback(
    (data: PostAuthBootstrapResponse, deepLinkOverride?: string | null) => {
      const m = data.activeMembership;
      if (m) {
        setOrgId(m.orgId);
        setOrgName(m.orgName);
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
          membershipId: m.membershipId,
          role: m.role,
          isPrimaryOwner: m.isPrimaryOwner,
          orgLifecycle: m.orgLifecycle,
          activationGeneration: m.activationGeneration,
          canonicalEmail: data.account.canonicalEmail,
          displayName: data.account.displayName || data.account.canonicalEmail,
          leaseExpiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
        });
        void hydrateFromBrowserStore();
      } else {
        setSavedDrafts([]);
        setSyncConflicts([]);
        setQuarantinedItems([]);
      }
      setUserEmail(data.account.canonicalEmail);
      setProfileName(data.account.displayName || data.account.canonicalEmail);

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
          setRoute({
            view: 'project',
            projectId: projId,
            destination: 'work_space',
            dashboardOpen: false
          });
        } else if (targetPath.startsWith('/projects')) {
          setRoute({ view: 'projects_browser' });
        } else if (targetPath.startsWith('/my-work')) {
          setRoute({ view: 'my_work', section: 'my_projects' });
        } else if (targetPath.startsWith('/library')) {
          setRoute({ view: 'library' });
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
      setUserEmail(data.account.canonicalEmail);
      setProfileName(data.account.displayName || data.account.canonicalEmail);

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
        .then((res) => setProjects(res.projects.filter(p => p.lifecycle === 'active').map(p => ({ ...p, id: p.projectId }))))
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
          await clearBrowserOfflineDataOnSignOut().catch(() => undefined);
          resetSession();
          return;
        }
        setBootstrap(data); setOrgName(m.orgName); setRole(m.role);
        setIsPrimaryOwner(m.isPrimaryOwner); setOrgLifecycle(m.orgLifecycle);
        const hint = loadOfflineSessionHint();
        if (hint?.membershipId === m.membershipId) saveOfflineSessionHint({ ...hint, orgName: m.orgName,
          role: m.role, isPrimaryOwner: m.isPrimaryOwner, orgLifecycle: m.orgLifecycle });
      } catch (err) {
        if (active && request === latest && err instanceof ApiClientError && [401, 403].includes(err.statusCode)) {
          active = false;
          setStage('loading'); clearOfflineSessionHint();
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
    let active = true;
    setConsolidatedNotices(null);
    if (stage === 'workspace' && !isOffline) {
      void webApiClient.listConsolidatedNotifications().then(res => {
        if (active) setConsolidatedNotices(res.notifications);
      }).catch(() => undefined);
    }
    return () => { active = false; };
  }, [stage, membershipId, isOffline, notificationsOpen, role]);
  useEffect(() => {
    if (!notificationsOpen) return;
    const trigger = document.activeElement as HTMLElement | null;
    panel.current?.querySelector('button')?.focus();
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { setNotificationsOpen(false); trigger?.focus(); } };
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !trigger?.contains(e.target as Node)) setNotificationsOpen(false);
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
              setOrgId(hint.orgId);
              setOrgName(hint.orgName);
              setMembershipId(hint.membershipId);
              setOrgLifecycle(hint.orgLifecycle);
              setRole('member');
              setIsPrimaryOwner(false);
              setUserEmail(hint.canonicalEmail);
              setProfileName(hint.displayName);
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
            setProfileName(deskAuth.canonicalEmail ?? 'Studio User');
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
        const res = await desktopBridge.startDesktopAuth({
          provider: method,
          mode: authMode,
          deepLinkPath: pendingDeepLink ?? undefined,
          inviteToken: pendingInviteToken ?? undefined
        });
        if (res.status === 'cancelled' || res.status === 'error') {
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

  const handleSignOut = async () => {
    setSubmitting(true);
    try {
      await webApiClient.signOut().catch(() => undefined);
      if (desktopBridge) {
        await desktopBridge.signOutDesktop().catch(() => undefined);
      } else {
        await clearBrowserOfflineDataOnSignOut().catch(() => undefined);
      }
      clearOfflineSessionHint();
    } finally {
      setBootstrap(null);
      setOrgId(null);
      setOrgName(null);
      setMembershipId(null);
      setUserEmail('');
      setMyProfile(null);
      setProfileName('');
      setProfileDesignation('');
      setProfilePhone('');
      setConsolidatedNotices(null);

      setProjects([]);
      setSections([]);
      setSubsections([]);
      setSavedDrafts([]);
      setSyncConflicts([]);
      setQuarantinedItems([]);
      setAuthError(null);
      setPendingDeepLink(null);
      window.history.replaceState(null, '', '/');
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

  const handleSaveNoteDraft = async (projectId: string) => {
    const trimmedTitle = noteTitle.trim();
    if (!trimmedTitle) return;

    const noteId = editingNoteId ?? crypto.randomUUID();
    const baseRevision = editingNoteId ? editingNoteRevision : 0;

    if (desktopBridge) {
      await desktopBridge.saveLocalDraftAndEnqueueOp({
        recordKind: 'project_note',
        recordId: noteId,
        orgId: orgId ?? '11111111-1111-4111-8111-111111111111',
        projectId,
        title: trimmedTitle,
        content: noteContent,
        baseRevision,
        dependsOn: []
      });
      setEditingNoteId(null);
      setEditingNoteRevision(0);
      setSaveMessage('Saved locally (Desktop encrypted SQLite)');
      return;
    }

    const res = await saveBrowserDraftAndEnqueueOp({
      id: noteId,
      projectId,
      recordKind: 'project_note',
      title: trimmedTitle,
      content: noteContent,
      rowRevision: baseRevision
    });
    setEditingNoteId(null);
    setEditingNoteRevision(0);
    setSavedDrafts((prev) => [res.record, ...prev.filter((d) => d.id !== res.record.id)]);
    setSaveMessage('Saved locally (Browser IndexedDB pending sync)');
    if (!isOffline) {
      void syncWorkspaceState();
    }
  };

  const handleResolveBrowserConflict = async (
    conflict: BrowserConflictRecord,
    resolution: 'keep_authoritative' | 'apply_local'
  ) => {
    const deviceId = getBrowserDeviceId();
    const newOpId = crypto.randomUUID();
    await webApiClient.resolveSyncConflict(conflict.conflictId, {
      resolution,
      newOpId,
      deviceId
    });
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
    const visibleProjects = projects.filter(p => p.personallyInvolved);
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
              await handleSignOut();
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
                setRoute({ view: 'home' });
                setStage('workspace');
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
    setAskQuery(null);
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
  const conversation = <>
    <WorkspaceConversation key={routeKey + threadIndex + questions.length + role}
      questions={questions} offline={isOffline} restricted={orgLifecycle === 'restricted'}
      projectId={route.view === 'project' ? route.projectId : undefined}
      backLabel={route.view === 'home' ? 'Back to Home' : 'Back to origin'}
      onBack={() => setAskQuery(null)} onNew={() => { setThreadIndex(scopeThreads.length); setAskQuery(''); }} />
    {scopeThreads.length > 1 && <details className="cw-conversation"><summary>Previous conversations</summary>
      {scopeThreads.map((thread, i) => <Button key={i} onClick={() => { setThreadIndex(i); setAskQuery(thread.at(-1) ?? ''); }}>{thread[0]}</Button>)}
    </details>}
  </>;
  const notificationList = (compact: boolean) => <Notifications notices={consolidatedNotices}
    onRead={async id => {
      await webApiClient.markNotificationRead(id);
      setConsolidatedNotices(prev => prev?.map(n => n.id === id ? { ...n, readAt: new Date().toISOString() } : n) ?? null);
    }}
    onViewAll={compact ? () => setRoute({ view: 'notifications' }) : undefined} />;
  const openPersonalProject = (projectId: string) => setRoute({
    view: 'project', projectId, origin: 'my_work', destination: 'work_space', dashboardOpen: false
  });
  const renderMainNonHomeContent = () => {
    if (route.view === 'project' && !projects.some(p => p.id === route.projectId)) return <p>Destination unavailable.</p>;
    if (route.view === 'org_settings' && role === 'member') return <p>Destination unavailable.</p>;
    if (askQuery !== null && !isDashboard) return conversation;
    switch (route.view) {
      case 'notifications': return notificationList(false);
      case 'my_work':
        return (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <h1 style={{ margin: 0, fontSize: '20px' }}>
              {route.section === 'my_projects'
                ? 'My Projects'
                : route.section === 'boards'
                  ? 'Boards'
                  : route.section === 'tasks'
                    ? 'Tasks'
                    : route.section === 'schedule'
                      ? 'Schedule'
                      : route.section === 'meetings'
                        ? 'Meetings'
                        : 'Pinned'}
            </h1>
            {route.section === 'my_projects' && buildMyProjectsHierarchy().length ?
              <HierarchyTree nodes={buildMyProjectsHierarchy()} onSelectProject={openPersonalProject} /> :
              <ContextualState kind="empty" title="Starts empty" message="Your work will appear here." />}
          </section>
        );

      case 'projects_browser':
        return (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <h1 style={{ margin: 0, fontSize: '20px' }}>Projects</h1>
              {orgLifecycle !== 'restricted' ? (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {(role === 'admin' || role === 'owner') && !isOffline ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newSectionName.trim()) return;
                        void webApiClient
                          .createProjectSection(newSectionName.trim())
                          .then(async () => {
                            setNewSectionName('');
                            await syncWorkspaceState();
                          });
                      }}
                      style={{ display: 'flex', gap: '6px', alignItems: 'center' }}
                    >
                      <input
                        aria-label="New section name"
                        placeholder="New section..."
                        value={newSectionName}
                        onChange={(e) => setNewSectionName(e.target.value)}
                        style={{
                          padding: '6px 8px',
                          borderRadius: 'var(--cw-radius-sm)',
                          border: '1px solid var(--cw-border-strong)',
                          background: 'var(--cw-bg-surface)',
                          color: 'var(--cw-text-primary)'
                        }}
                      />
                      <Button type="submit" variant="secondary" size="sm" data-testid="add-section-btn">
                        Add Section
                      </Button>
                    </form>
                  ) : null}
                  <Button
                    variant="primary"
                    data-testid="new-project-button"
                    onClick={() => setNewProjectOpen(true)}
                  >
                    + New Project
                  </Button>
                </div>
              ) : null}
            </div>

            {sections.length > 0 ? (
              <div
                data-testid="shared-hierarchy-sections"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px',
                  alignItems: 'center'
                }}
              >
                {sections.map((sec) => (
                  <div
                    key={sec.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: 'var(--cw-radius-pill)',
                      border: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-surface)',
                      fontSize: '12px'
                    }}
                  >
                    <span>{sec.name}</span>
                    {(role === 'admin' || role === 'owner') && orgLifecycle !== 'restricted' && !isOffline ? (
                      <button
                        type="button"
                        aria-label={`Remove section ${sec.name}`}
                        onClick={() => {
                          void webApiClient
                            .deleteProjectSection(sec.id)
                            .then(() => syncWorkspaceState());
                        }}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--cw-text-secondary)',
                          cursor: 'pointer',
                          padding: '0 2px'
                        }}
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {projects.length === 0 ? (
              <ContextualState
                kind="empty"
                title="No Projects yet"
                message="Create a Project using only a name; storage connections and Team structure remain optional."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {projects.map((p) => {
                  const secLabel = sections.find((s) => s.id === p.sectionId)?.name;
                  return (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '12px 14px',
                        background: 'var(--cw-bg-surface)',
                        border: '1px solid var(--cw-border-subtle)',
                        borderRadius: 'var(--cw-radius-md)'
                      }}
                    >
                      <button
                        type="button"
                        data-testid={`project-row-${p.id}`}
                        onClick={() =>
                          setRoute({
                            view: 'project',
                            projectId: p.id,
                            destination: 'work_space',
                            dashboardOpen: false
                          })
                        }
                        style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--cw-text-primary)',
                          font: 'inherit',
                          fontWeight: 500,
                          textAlign: 'left',
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        <span>{p.name}</span>
                        {secLabel ? (
                          <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                            · {secLabel}
                          </span>
                        ) : null}
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {p.effectiveAccess === 'full' && sections.length > 0 && orgLifecycle !== 'restricted' && !isOffline ? (
                          <select
                            aria-label={`Section for ${p.name}`}
                            value={p.sectionId ?? ''}
                            onChange={(e) => {
                              const nextSec = e.target.value || null;
                              void webApiClient
                                .moveProjectHierarchy(p.id, {
                                  sectionId: nextSec,
                                  subsectionId: null,
                                  expectedHierarchyRevision: p.hierarchyRevision
                                })
                                .then(() => syncWorkspaceState());
                            }}
                            style={{ fontSize: '12px', padding: '4px 6px' }}
                          >
                            <option value="">Ungrouped</option>
                            {sections.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        ) : null}
                        {p.syncState && p.syncState !== 'server_accepted' ? (
                          <StatusPill tone="warning">{p.syncState}</StatusPill>
                        ) : (
                          <StatusPill tone="neutral">Open Work Space</StatusPill>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );

      case 'project': {
        const proj = projects.find((p) => p.id === route.projectId) ?? {
          id: route.projectId,
          name: 'Project'
        };
        return (
          <ProjectShell
            projectName={proj.name}
            activeDestination={route.destination}
            dashboardOpen={route.dashboardOpen}
            onOpenDashboard={() => setRoute({ ...route, dashboardOpen: true })}
            onCloseDashboard={() => setRoute({ ...route, dashboardOpen: false })}
            onSelectDestination={(dest) => setRoute({ ...route, destination: dest })}
            onSubmitProjectAskSearch={submitQuery}
            dashboardContent={askQuery !== null ? conversation : null}
          >
            {route.destination === 'overview' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
                <h2 style={{ margin: 0, fontSize: '16px' }}>Overview — Project Notes</h2>
                <div
                  style={{
                    background: 'var(--cw-bg-surface)',
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-lg)',
                    padding: 'var(--cw-space-4)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--cw-space-3)'
                  }}
                >
                  <TextField
                    label="Note Title"
                    placeholder="Untitled Note"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                  />
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 500 }}>
                    Content
                    <textarea
                      rows={3}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      placeholder="Write project context..."
                      style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--cw-radius-md)',
                        border: '1px solid var(--cw-border-strong)',
                        background: 'var(--cw-bg-surface)',
                        color: 'var(--cw-text-primary)',
                        font: 'inherit'
                      }}
                    />
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Button
                      variant="primary"
                      data-testid="save-local-note-btn"
                      disabled={orgLifecycle === 'restricted' || !noteTitle.trim()}
                      onClick={() => void handleSaveNoteDraft(proj.id)}
                    >
                      Save locally
                    </Button>
                    {saveMessage ? (
                      <span data-testid="local-save-status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        {saveMessage}
                      </span>
                    ) : null}
                  </div>
                </div>

                {savedDrafts.filter((d) => d.projectId === proj.id).length > 0 ? (
                  <div data-testid="persisted-local-drafts" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {savedDrafts
                      .filter((d) => d.projectId === proj.id)
                      .map((d) => (
                        <div
                          key={d.id}
                          style={{
                            padding: '10px 12px',
                            background: 'var(--cw-bg-surface)',
                            border: '1px solid var(--cw-border-subtle)',
                            borderRadius: 'var(--cw-radius-md)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px'
                          }}
                        >
                          <div style={{ flex: 1 }}>
                            <strong>{d.title}</strong>
                            <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{d.content}</div>
                          </div>
                          {orgLifecycle !== 'restricted' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              data-testid={`edit-note-${d.id}`}
                              onClick={() => {
                                setEditingNoteId(d.id);
                                setEditingNoteRevision(d.rowRevision);
                                setNoteTitle(d.title);
                                setNoteContent(d.content);
                              }}
                            >
                              Edit
                            </Button>
                          ) : null}
                          <StatusPill tone={d.syncState === 'server_accepted' ? 'neutral' : 'warning'}>
                            {d.syncState}
                          </StatusPill>
                        </div>
                      ))}
                  </div>
                ) : null}

                {syncConflicts.length > 0 ? (
                  <div data-testid="sync-conflict-panel" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <h3 style={{ margin: 0, fontSize: '14px' }}>Conflicting Changes</h3>
                    {syncConflicts.map((c) => (
                      <div
                        key={c.conflictId}
                        style={{
                          padding: '12px',
                          borderRadius: 'var(--cw-radius-md)',
                          border: '1px solid var(--cw-border-strong)',
                          background: 'var(--cw-bg-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ fontSize: '13px', fontWeight: 600 }}>
                          Conflict on {c.recordKind} (server rev {c.detail.authoritativeRevision})
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                          Server version: {JSON.stringify(c.detail.authoritativeContent)}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                          Your local version: {JSON.stringify(c.localPayload)}
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <Button
                            size="sm"
                            variant="secondary"
                            data-testid={`conflict-keep-auth-${c.conflictId}`}
                            onClick={() => void handleResolveBrowserConflict(c, 'keep_authoritative')}
                          >
                            Keep server version
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            data-testid={`conflict-apply-local-${c.conflictId}`}
                            onClick={() => void handleResolveBrowserConflict(c, 'apply_local')}
                          >
                            Apply my local draft
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {quarantinedItems.length > 0 ? (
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
                ) : null}

                {persistenceDiag ? (
                  <p style={{ margin: 0, fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                    {persistenceDiag.limitationNote}
                  </p>
                ) : null}
              </div>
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
              title="Unavailable"
              message="Organisation Settings is restricted to active Organisation Admins and Owners."
            />
          );
        }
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
              activeId={route.tab}
              onSelect={(id) =>
                setRoute({
                  view: 'org_settings',
                  tab: id as 'general' | 'connections' | 'billing' | 'management'
                })
              }
            />
            <ContextualState
              kind="empty"
              title={
                route.tab === 'billing'
                  ? 'Subscription & Billing'
                  : route.tab === 'management'
                    ? `Organisation Management (${isPrimaryOwner ? 'Primary Owner' : 'Owners only'})`
                    : route.tab === 'connections'
                      ? 'Connections'
                      : 'General'
              }
              message={
                route.tab === 'billing'
                  ? '30-day full trial · Active Member bands 1 / 5 / 10 / 20 / 21–50 · 51+ Contact us (PROD-BILL-50).'
                  : 'Governance and Organisation settings unlock in subsequent phases.'
              }
            />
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <strong style={{ fontSize: '14px' }}>Appearance</strong>
                <div style={{ display: 'flex', gap: '8px' }}>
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
                  <strong style={{ fontSize: '15px' }}>Canonical Verified Email</strong>
                  <div>{userEmail} · Verified (visible to active Organisation Members)</div>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    Full Change Email, sign-in method linking, Connected Services, Active Sessions, and Export My Data panels follow in their dedicated Account & Security phase.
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
        return (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
            <h1 style={{ margin: 0, fontSize: '20px' }}>Help & Guides</h1>
            <ContextualState
              kind="empty"
              title="Quick Start (Optional)"
              message="Creative Work OS organises Projects, Notes, Tasks, Schedule, and Meetings around your existing customer-controlled storage without uploading authoritative files."
            />
          </section>
        );

      default:
        return (
          <ContextualState
            kind="empty"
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
        orgLogoUrl={bootstrap?.activeMembership?.orgLogoUrl}
        userAvatarUrl={myProfile?.avatarUrl}
        showPersistentTopNav={route.view !== 'home'}
        activeTopNav={activeTopNav}
        onNavigateTopNav={(dest) => {
          setAskQuery(null);
          if (dest === 'home') setRoute({ view: 'home' });
          if (dest === 'my_work') setRoute({ view: 'my_work', section: 'my_projects' });
          if (dest === 'projects') setRoute({ view: 'projects_browser' });
          if (dest === 'library') setRoute({ view: 'library' });
        }}
        isOffline={isOffline}
        unreadNotificationsCount={unreadCount}
        onOpenNotifications={() => setNotificationsOpen((prev) => !prev)}
        userDisplayName={profileName}
        userEmail={userEmail}
        userRole={role}
        orgLifecycle={orgLifecycle}
        onOpenProfile={() => setRoute({ view: 'profile', tab: 'info' })}
        onOpenHelp={() => setRoute({ view: 'help' })}
        onSignOut={() => void handleSignOut()}
        onToggleMobileSidebar={toggleSidebar}
      />

      {notificationsOpen && <div className="cw-panel" ref={panel}>{notificationList(true)}</div>}

      {route.view === 'home' ? (
        askQuery !== null ? (
          <main>{conversation}<AskSearchComposer variant="home" onSubmitQuery={submitQuery} /></main>
        ) : (
          <HomeHub
            role={role}
            orgLifecycle={orgLifecycle}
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
            setAskQuery(null);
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
            if (!newProjectName.trim() || orgLifecycle === 'restricted') return;
            const trimmed = newProjectName.trim();
            const chosenSection = newProjectSectionId || null;
            void (async () => {
              let id: string = crypto.randomUUID();
              let syncState = 'server_accepted';
              if (desktopBridge) {
                await desktopBridge.saveLocalDraftAndEnqueueOp({
                  recordKind: 'project',
                  recordId: id,
                  orgId: orgId ?? '11111111-1111-4111-8111-111111111111',
                  projectId: id,
                  title: trimmed,
                  content: '',
                  sectionId: chosenSection,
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
                  rowRevision: 0
                });
                syncState = 'pending_local';
                setSaveMessage('Project saved locally (Browser IndexedDB pending sync)');
              } else {
                try {
                  const created = await webApiClient.createProject({
                    idempotencyKey: crypto.randomUUID(),
                    name: trimmed,
                    ...(chosenSection ? { sectionId: chosenSection } : {})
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
                      rowRevision: 0
                    });
                    syncState = 'pending_local';
                    setSaveMessage('Project saved locally (Browser IndexedDB pending sync)');
                  } else {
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
                  subsectionId: null,
                  effectiveAccess: 'full',
                  rowRevision: syncState === 'pending_local' ? 0 : 1,
                  hierarchyRevision: 1,
                  syncState
                },
                ...prev
              ]);
              setNewProjectName('');
              setNewProjectSectionId('');
              setNewProjectOpen(false);
              setRoute({
                view: 'project',
                projectId: id,
                destination: 'work_space',
                dashboardOpen: false
              });
            })();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <TextField
            label="Project name"
            required
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
          />
          {sections.length > 0 ? (
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 500 }}>
              Section (optional)
              <select
                value={newProjectSectionId}
                onChange={(e) => setNewProjectSectionId(e.target.value)}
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
          ) : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="secondary" onClick={() => setNewProjectOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="confirm-new-project">
              Create Project
            </Button>
          </div>
        </form>
      </Dialog>


    </div>
  );
};
