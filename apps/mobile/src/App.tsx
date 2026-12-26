import React, { useEffect, useState } from 'react';
import { AuthEntryIntent, AuthEntryMethod, OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import {
  applyAppearanceTheme,
  type AppearanceMode,
  AuthEntryView,
  Button,
  ContextualState,
  DesignSystemProvider,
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

  const account = {
    appearance, onChangeAppearance: setAppearance, userDisplayName, userProviderIdentity, userEmail, userRole,
    onOpenProfile: () => { onOpenProfile?.(); setDrawerOpen(false); setView('profile'); },
    onOpenHelp: () => { onOpenHelp?.(); setDrawerOpen(false); setView('help'); },
    onSignOut: () => { if (onSignOut) void onSignOut().then(() => setSignedIn(false)); else setSignedIn(false); }
  };
  const ask = (query: string) => { onSubmitAskSearch?.(query); setPendingQuery(query); setView('ask_search'); };
  const reviewSubscription = () => { onReviewSubscription?.(); setDrawerOpen(false); setView('billing'); };

  return (
    <DesignSystemProvider appearance={appearance}>
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
        {view === 'home' ? (
          <HomeHub role={userRole} orgName={orgName} orgLifecycle={orgLifecycle} userDisplayName={userDisplayName} userEmail={userEmail} isOffline={isOffline} unreadNotifications={unreadNotificationsCount} account={account}
            onNavigate={(dest) => { onNavigate?.(dest); setView(dest); }} onReviewSubscription={reviewSubscription} onSubmit={ask} />
        ) : (
      <NonHomeShell
        sidebarOpen={drawerOpen}
        mobile
        orgName={orgName}
        orgLogoUrl={orgLogoUrl}
        account={account}
        header={{
          onBack: () => setView('home'), onSearch: ask, isOffline, unreadNotificationsCount, notificationsOpen: view === 'notifications',
          onOpenNotifications: () => { onOpenNotifications?.(); setDrawerOpen(false); setView((prev) => (prev === 'notifications' ? 'home' : 'notifications')); }
        }}
        onToggleSidebar={() => setDrawerOpen((prev) => !prev)}
        onCloseSidebar={() => setDrawerOpen(false)}
        active={(['my_work', 'library', 'boards', 'tasks', 'schedule', 'meetings'] as const).find((place) => place === view) ?? null}
        onNavigate={(place) => {
          setDrawerOpen(false);
          if (place === 'chat') return;
          if (place !== 'home') onNavigate?.(place);
          setView(place);
        }}
        orgLifecycle={orgLifecycle}
        role={userRole}
        onReviewSubscription={reviewSubscription}
        onSubmitAskSearch={ask}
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
              <Button variant="secondary" onClick={() => setView('home')}>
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
