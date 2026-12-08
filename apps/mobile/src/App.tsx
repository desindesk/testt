import React, { useState } from 'react';
import { AuthEntryIntent, AuthEntryMethod, OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { AuthEntryView, GlobalHeader, HomeHub, PreHomeShell } from '@cwos/ui';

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
  onStartProviderSignIn?: (method: 'google' | 'microsoft', mode: AuthEntryIntent) => Promise<void>;
  onSignOut?: () => Promise<void>;
}

/**
 * Capacitor Mobile Application Shell bridging Pre-Home system-browser PKCE authentication
 * and the calm Home destination hub without pre-populating empty workspaces.
 */
export const MobileAppShell: React.FC<MobileAppShellProps> = ({
  initialSignedIn = false,
  orgName = 'Studio Workspace',
  orgLogoUrl = null,
  userDisplayName = '',
  userProviderIdentity = null,
  userEmail = 'member@studio.test',
  userRole = 'member',
  orgLifecycle = 'active',
  isOffline = false,
  onStartProviderSignIn,
  onSignOut
}) => {
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [email, setEmail] = useState('');
  const [mode, setMode] = useState<AuthEntryIntent>('signin');

  if (!signedIn) {
    return (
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
    );
  }

  return (
    <div>
      <GlobalHeader
        orgName={orgName}
        orgLogoUrl={orgLogoUrl}
        showPersistentTopNav={false}
        isOffline={isOffline}
        unreadNotificationsCount={0}
        onOpenNotifications={() => undefined}
        userDisplayName={userDisplayName}
        userProviderIdentity={userProviderIdentity}
        userEmail={userEmail}
        userRole={userRole}
        orgLifecycle={orgLifecycle}
        onOpenProfile={() => undefined}
        onOpenHelp={() => undefined}
        onSignOut={() => {
          if (onSignOut) {
            void onSignOut().then(() => setSignedIn(false));
          } else {
            setSignedIn(false);
          }
        }}
      />
      <HomeHub
        role={userRole}
        orgLifecycle={orgLifecycle}
        onNavigate={() => undefined}
        onSubmitAskSearch={() => undefined}
      />
    </div>
  );
};
