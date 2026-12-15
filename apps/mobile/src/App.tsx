import React, { useState } from 'react';
import { AuthEntryIntent, AuthEntryMethod, OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import {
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
  onStartProviderSignIn?: (method: 'google' | 'microsoft', mode: AuthEntryIntent) => Promise<void>;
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

  if (!signedIn || !orgName || !userEmail || !userRole || !orgLifecycle) {
    return (
      <DesignSystemProvider allowDevOverrides={false}>
        <PreHomeShell isOffline={isOffline}>
          <AuthEntryView
            mode={mode}
            email={email}
            onEmailChange={setEmail}
            onSwitchMode={setMode}
            onProviderContinue={(method: AuthEntryMethod) => {
              if ((method === 'google' || method === 'microsoft') && onStartProviderSignIn) {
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
    view === 'my_work'
      ? 'my_work'
      : view === 'projects'
        ? 'projects'
        : view === 'library'
          ? 'library'
          : undefined;

  return (
    <DesignSystemProvider allowDevOverrides={false}>
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <GlobalHeader
        orgName={orgName}
        orgLogoUrl={orgLogoUrl}
        showPersistentTopNav={view !== 'home'}
        activeTopNav={activeTopNav}
        onNavigateTopNav={(dest) => {
          setDrawerOpen(false);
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
      {view === 'home' ? (
        <HomeHub
          role={userRole}
          orgLifecycle={orgLifecycle}
          userDisplayName={userDisplayName}
          aiAvailable={!isOffline && orgLifecycle !== 'restricted'}
          onNavigate={(dest) => {
            onNavigate?.(dest);
            setDrawerOpen(false);
            setView(dest);
          }}
          onReviewSubscription={() => {
            onReviewSubscription?.();
            setDrawerOpen(false);
            setView('billing');
          }}
          onSubmitAskSearch={(query) => {
            onSubmitAskSearch?.(query);
            setPendingQuery(query);
            setView('ask_search');
          }}
        />
      ) : (
        <NonHomeShell
          sidebarOpen={drawerOpen}
          mobile
          onToggleSidebar={() => setDrawerOpen((prev) => !prev)}
          onCloseSidebar={() => setDrawerOpen(false)}
          activeSidebarSection={view === 'my_work' ? 'my_projects' : null}
          onSelectSidebarSection={() => {
            setDrawerOpen(false);
            setView('my_work');
          }}
          myProjectsHierarchy={[]}
          onSelectProject={() => setDrawerOpen(false)}
          orgLifecycle={orgLifecycle}
          role={userRole}
          onReviewSubscription={() => {
            onReviewSubscription?.();
            setView('billing');
          }}
          onSubmitAskSearch={(query) => {
            onSubmitAskSearch?.(query);
            setPendingQuery(query);
            setView('ask_search');
          }}
        >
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
              <Button variant="secondary" size="sm" onClick={() => setView('home')}>
                Back to Home
              </Button>
            }
          />
        </NonHomeShell>
      )}
      </div>
    </DesignSystemProvider>
  );
};
