import React, { useEffect, useState } from 'react';
import { AuthEntryIntent, AuthEntryMethod, OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import {
  applyAppearanceTheme,
  type AppearanceMode,
  AuthEntryView,
  Button,
  ContextualState,
  DesignSystemProvider,
  GlobalHeader,
  HomeDestination,
  HomeHub,
  NonHomeShell,
  PreHomeShell
} from '@cwos/ui';

export interface MobileAppShellProps {
  initialSignedIn?: boolean;
  orgName?: string;
  orgLogoUrl?: string | null;
  userDisplayName?: string;
  userProviderIdentity?: string | null;
  userEmail?: string;
  userRole?: OrganisationRole;
  orgLifecycle?: OrganisationLifecycle;
  isOffline?: boolean;
  unreadNotificationsCount?: number;
  onStartProviderSignIn?: (method: 'google' | 'microsoft' | 'apple', mode: AuthEntryIntent) => Promise<void>;
  onSignOut?: () => Promise<void>;
  onNavigate?: (destination: HomeDestination) => void;
  onOpenNotifications?: () => void;
  onOpenProfile?: () => void;
  onOpenHelp?: () => void;
  onReviewSubscription?: () => void;
  onSubmitAskSearch?: (query: string) => void;
}

type MobileShellView =
  | 'home'
  | HomeDestination
  | 'profile'
  | 'help'
  | 'notifications'
  | 'billing'
  | 'ask_search';

/**
 * Capacitor Mobile Application Shell bridging Pre-Home system-browser PKCE authentication
 * and the calm Home destination hub without pre-populating empty workspaces.
 */
export const MobileAppShell: React.FC<MobileAppShellProps> = ({
  initialSignedIn = false,
  orgName = '',
  orgLogoUrl = null,
  userDisplayName = '',
  userProviderIdentity = null,
  userEmail = '',
  userRole,
  orgLifecycle,
  isOffline = false,
  unreadNotificationsCount = 0,
  onStartProviderSignIn,
  onSignOut,
  onNavigate,
  onOpenNotifications,
  onOpenProfile,
  onOpenHelp,
  onReviewSubscription,
  onSubmitAskSearch
}) => {
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [email, setEmail] = useState('');
  const [mode, setMode] = useState<AuthEntryIntent>('signin');
  const [view, setView] = useState<MobileShellView>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);

  const [appearance, setAppearance] = useState<AppearanceMode>(() => {
    try {
      const saved = localStorage.getItem('cwos-mobile-appearance');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch { /* optional device preference */ }
    return 'system';
  });
  useEffect(() => {
    applyAppearanceTheme(appearance);
    try { localStorage.setItem('cwos-mobile-appearance', appearance); } catch { /* optional device preference */ }
    if (appearance !== 'system' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => applyAppearanceTheme('system');
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, [appearance]);

  if (!signedIn || !orgName || !userEmail || !userRole || !orgLifecycle) {
    return (
      <DesignSystemProvider appearance={appearance}>
        <PreHomeShell isOffline={isOffline}>
          <AuthEntryView
            mode={mode}
            email={email}
            onEmailChange={setEmail}
            onSwitchMode={setMode}
            onProviderContinue={(method: AuthEntryMethod) => {
              if (method !== 'email' && onStartProviderSignIn) {
                void onStartProviderSignIn(method, mode);
              }
            }}
            onSubmitEmailSignIn={async () => undefined}
            onSubmitEmailSignUp={async () => undefined}
            onForgotPassword={() => undefined}
          />
        </PreHomeShell>
      </DesignSystemProvider>
    );
  }

  const activeTopNav =
    view === 'home'
      ? 'home'
      : view === 'my_work' || view === 'projects'
        ? 'my_work'
        : view === 'library'
            ? 'library'
            : view === 'people'
              ? 'people'
              : view === 'contacts'
                ? 'contacts'
                : view === 'org_settings'
                  ? 'org_settings'
                  : undefined;

  return (
    <DesignSystemProvider appearance={appearance}>
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <GlobalHeader
        appearance={appearance}
        onChangeAppearance={setAppearance}
        orgName={orgName}
        orgLogoUrl={orgLogoUrl}
        showPersistentTopNav={view !== 'home'}
        activeTopNav={activeTopNav}
        onNavigateTopNav={(dest) => {
          setDrawerOpen(false);
          if (dest === 'chat') return;
          if (dest !== 'home') onNavigate?.(dest);
          setView(dest);
        }}
        isOffline={isOffline}
        unreadNotificationsCount={unreadNotificationsCount}
        notificationsOpen={view === 'notifications'}
        onOpenNotifications={() => {
          onOpenNotifications?.();
          setDrawerOpen(false);
          setView((prev) => (prev === 'notifications' ? 'home' : 'notifications'));
        }}
        userDisplayName={userDisplayName}
        userProviderIdentity={userProviderIdentity}
        userEmail={userEmail}
        userRole={userRole}
        orgLifecycle={orgLifecycle}
        onOpenProfile={() => {
          onOpenProfile?.();
          setDrawerOpen(false);
          setView('profile');
        }}
        onOpenHelp={() => {
          onOpenHelp?.();
          setDrawerOpen(false);
          setView('help');
        }}
        onSignOut={() => {
          if (onSignOut) {
            void onSignOut().then(() => setSignedIn(false));
          } else {
            setSignedIn(false);
          }
        }}
        onToggleMobileSidebar={() => setDrawerOpen((prev) => !prev)}
      />
      <NonHomeShell
        sidebarOpen={drawerOpen}
        mobile
        onToggleSidebar={() => setDrawerOpen((prev) => !prev)}
        onCloseSidebar={() => setDrawerOpen(false)}
        activeSidebarSection={view === 'my_work' ? 'tasks' : null}
        onSelectSidebarSection={() => {
          setDrawerOpen(false);
          setView('my_work');
        }}
        onOpenHome={() => {
          setDrawerOpen(false);
          setView('home');
        }}
        homeActive={view === 'home'}
        onOpenWorkspace={() => {
          setDrawerOpen(false);
          onNavigate?.('my_work');
          setView('my_work');
        }}
        workspaceActive={view === 'my_work' || view === 'projects'}
        onOpenLibrary={() => {
          setDrawerOpen(false);
          onNavigate?.('library');
          setView('library');
        }}
        libraryActive={view === 'library'}
        account={{
          userDisplayName,
          userProviderIdentity,
          userEmail,
          userSubtitle: userRole.charAt(0).toUpperCase() + userRole.slice(1),
          appearance,
          onChangeAppearance: setAppearance,
          onOpenProfile: () => {
            onOpenProfile?.();
            setDrawerOpen(false);
            setView('profile');
          },
          onOpenOrgSettings:
            userRole === 'owner' || userRole === 'admin'
              ? () => {
                  setDrawerOpen(false);
                  onNavigate?.('org_settings');
                  setView('org_settings');
                }
              : undefined,
          onOpenHelp: () => {
            onOpenHelp?.();
            setDrawerOpen(false);
            setView('help');
          },
          onSignOut: () => {
            if (onSignOut) {
              void onSignOut().then(() => setSignedIn(false));
            } else {
              setSignedIn(false);
            }
          }
        }}
        orgLifecycle={orgLifecycle}
        role={userRole}
        onReviewSubscription={() => {
          onReviewSubscription?.();
          setView('billing');
        }}
        isHome={view === 'home'}
        onSubmitAskSearch={(query) => {
          onSubmitAskSearch?.(query);
          setPendingQuery(query);
          setView('ask_search');
        }}
      >
        {view === 'home' ? (
          <HomeHub
            role={userRole}
            orgName={orgName}
            orgLifecycle={orgLifecycle}
            userDisplayName={userDisplayName}
            userEmail={userEmail}
            isOffline={isOffline}
            onNavigate={(dest) => {
              onNavigate?.(dest);
              setView(dest);
            }}
            onReviewSubscription={() => {
              onReviewSubscription?.();
              setDrawerOpen(false);
              setView('billing');
            }}
            onSubmit={(query) => {
              onSubmitAskSearch?.(query);
              setPendingQuery(query);
              setView('ask_search');
            }}
          />
        ) : (
          <ContextualState
            kind={view === 'ask_search' ? 'partial' : 'empty'}
            headingLevel={1}
            title={
              view === 'ask_search'
                ? 'Ask / Search'
                : view === 'org_settings' || view === 'billing'
                  ? 'Organisation Settings'
                  : view.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
            }
            message={
              view === 'ask_search'
                ? pendingQuery
                  ? `Search and AI workspace processing for "${pendingQuery}" requires the connected web workspace bundle.`
                  : 'Ask / Search processing requires the connected web workspace bundle.'
                : 'Workspace destination active.'
            }
            action={
              <Button variant="secondary" onClick={() => setView('home')}>
                Back to Home
              </Button>
            }
          />
        )}
      </NonHomeShell>
      </div>
    </DesignSystemProvider>
  );
};
