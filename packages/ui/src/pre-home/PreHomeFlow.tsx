import React, { useState } from 'react';
import { AuthEntryIntent, AuthEntryMethod, LIFECYCLE_CONSTANTS } from '@cwos/domain';
import { Button } from '../components/Button';
import { TextField } from '../components/InputsAndPills';
import { ContextualState } from '../components/StructureAndForms';
import { AuthCard } from './auth/AuthCard';
import { AuthTabs } from './auth/AuthTabs';
import { SignInForm } from './auth/SignInForm';
import { SignUpForm } from './auth/SignUpForm';
import { DemoPeoplePicker, type DemoPeople } from './auth/DemoPeople';
import { SocialLoginButtons } from './auth/SocialLoginButtons';
import { SecurityFooter } from './auth/SecurityFooter';
import { PasswordInput } from './auth/PasswordInput';
import { EmailInput } from './auth/EmailInput';

export interface PreHomePendingInviteItem {
  invitationId: string;
  orgId: string;
  orgName: string;
  invitedEmail: string;
  expiresAt: string;
}

/** The dark card, with nothing of the workspace in it. */
export const PreHomeShell = AuthCard;

export interface AuthEntryViewProps {
  mode: AuthEntryIntent;
  email: string;
  onEmailChange: (value: string) => void;
  onSwitchMode: (nextMode: AuthEntryIntent) => void;
  onProviderContinue: (method: AuthEntryMethod) => void;
  onHostedEmailSignIn?: () => void;
  onSubmitEmailSignIn: (email: string, password: string) => Promise<void>;
  onSubmitEmailSignUp: (params: {
    email: string;
    password: string;
    displayName?: string;
    termsAccepted: boolean;
    privacyAcknowledged: boolean;
    marketingOptIn: boolean;
  }) => Promise<void>;
  onForgotPassword: () => void;
  onCancelPendingBrowserAuth?: () => void;
  /** Missing where nothing lies behind this page. */
  onBack?: () => void;
  awaitingBrowserAuth?: boolean;
  submitting?: boolean;
  isOffline?: boolean;
  hasPreservedInvite?: boolean;
  hasPreservedDeepLink?: boolean;
  errorMessage?: string | null;
  terms?: TermsDocumentLinks | null;
  /** Set only by the server of a populated demo. */
  demo?: DemoPeople | null;
}

export interface TermsDocumentLinks {
  termsUrl: string | null;
  privacyUrl: string | null;
}

/** The two documents a person agrees to. Where this installation has not published them, the link says so. */
const TermsLinks: React.FC<{ terms?: TermsDocumentLinks | null; of: (terms: React.ReactNode, privacy: React.ReactNode) => React.ReactNode }> = ({ terms, of }) => {
  const [missing, setMissing] = useState(false);
  const document = (label: string, url?: string | null) =>
    url ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a> : <button type="button" className="cw-auth-link" onClick={() => setMissing(true)}>{label}</button>;
  return (
    <>
      {of(document('Terms and Conditions', terms?.termsUrl), document('Privacy Policy', terms?.privacyUrl))}
      {missing ? <span role="status" data-testid="terms-not-published" style={{ display: 'block', marginTop: 4 }}>The full text is not published in this version of the app.</span> : null}
    </>
  );
};

/** For people who did not come through the sign-up page, and once for each new version. Nothing of the workspace opens before. */
export const TermsAcceptanceView: React.FC<{
  canonicalEmail: string;
  terms?: TermsDocumentLinks | null;
  submitting?: boolean;
  isOffline?: boolean;
  errorMessage?: string | null;
  onAccept: () => Promise<void>;
  onDecline: () => Promise<void>;
}> = ({ canonicalEmail, terms, submitting = false, isOffline = false, errorMessage = null, onAccept, onDecline }) => {
  return (
    <form
      noValidate
      data-testid="terms-acceptance-view"
      onSubmit={(e) => {
        e.preventDefault();
        void onAccept();
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
    >
      <h1>Before you start</h1>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>You are signed in as {canonicalEmail}.</p>
      <p style={{ margin: 0, fontSize: '13px' }}><TermsLinks terms={terms} of={(a, b) => <>By continuing, you accept the {a} and acknowledge the {b}.</>} /></p>
      {isOffline ? <p role="status" style={{ margin: 0, fontSize: '13px' }}>Connect to the internet to continue.</p> : null}
      {errorMessage ? (
        <div id="cw-terms-error" role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>{errorMessage}</div>
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
        <Button type="submit" variant="primary" disabled={submitting || isOffline} data-testid="terms-accept-btn">
          {submitting ? 'Saving…' : 'Continue'}
        </Button>
        <Button variant="secondary" disabled={submitting} data-testid="terms-decline-btn" onClick={() => void onDecline()}>
          Sign out
        </Button>
      </div>
    </form>
  );
};

/** Signing in and signing up are two states of one card. */
export const AuthEntryView: React.FC<AuthEntryViewProps> = ({
  mode, email, onEmailChange, onSwitchMode, onProviderContinue, onHostedEmailSignIn, onSubmitEmailSignIn, onSubmitEmailSignUp, onForgotPassword, onCancelPendingBrowserAuth, onBack,
  awaitingBrowserAuth = false, submitting = false, isOffline = false, hasPreservedInvite = false, hasPreservedDeepLink = false, errorMessage = null, terms = null, demo = null
}) => {
  const entry = { email, onEmailChange, submitting, isOffline, errorMessage };
  return (
    <>
      <AuthTabs mode={mode} onChange={onSwitchMode} />
      <h1>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h1>
      {hasPreservedInvite ? <p className="cw-auth-tip" data-testid="preserved-invite-notice">Someone invited you. Use the email address the invitation was sent to.</p>
        : hasPreservedDeepLink ? <p className="cw-auth-tip" data-testid="preserved-deeplink-notice">Sign in to open the page you were sent.</p> : null}
      {isOffline ? <p className="cw-auth-tip" role="status">You are offline. Connect to the internet to sign in or sign up.</p> : null}
      {awaitingBrowserAuth ? (
        <div className="cw-auth-tip" data-testid="awaiting-browser-auth">
          <p>Finish signing in in your browser. This window then continues by itself.</p>
          {onCancelPendingBrowserAuth ? <Button variant="secondary" onClick={onCancelPendingBrowserAuth}>Cancel browser sign-in</Button> : null}
        </div>
      ) : (<>
      {demo && mode === 'signin' ? <><DemoPeoplePicker demo={demo} disabled={submitting || isOffline} onChoose={(email, password) => void onSubmitEmailSignIn(email, password)} /><div className="cw-auth-or"><span>or with an email address</span></div></> : null}
      {mode === 'signin'
        ? <SignInForm {...entry} onSubmit={onSubmitEmailSignIn} onForgotPassword={onForgotPassword} />
        : <SignUpForm {...entry} onSubmit={onSubmitEmailSignUp} statement={(
          <p className="cw-auth-terms" data-testid="signup-terms">
            <TermsLinks terms={terms} of={(a, b) => <>By creating an account or signing up with a provider below, you agree to our {a} and acknowledge our {b}.</>} />
          </p>
        )} />}
      {demo ? null : <SocialLoginButtons mode={mode} disabled={submitting || isOffline} onContinue={onProviderContinue} />}
      {!demo && mode === 'signin' && onHostedEmailSignIn && <Button variant="secondary"
        disabled={submitting || isOffline} onClick={onHostedEmailSignIn}>Sign in with Auth0</Button>}
      </>)}
      <SecurityFooter onBack={onBack} />
    </>
  );
};

export const EmailVerificationView: React.FC<{
  canonicalEmail: string;
  expiredOrInvalid?: 'expired' | 'invalid' | null;
  statusMessage?: string | null;
  devVerificationCode?: string | null;
  submitting?: boolean;
  isOffline?: boolean;
  onResend: () => Promise<void>;
  onRecheck: () => Promise<void>;
  onSubmitToken?: (token: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}> = ({
  canonicalEmail,
  expiredOrInvalid = null,
  statusMessage = null,
  devVerificationCode = null,
  submitting = false,
  isOffline = false,
  onResend,
  onRecheck,
  onSubmitToken,
  onSignOut
}) => {
  const [tokenInput, setTokenInput] = useState('');
  // Without an email service, as in the Local Demo, the server hands the code to this page and nothing was sent.
  const unsentCode = onSubmitToken ? devVerificationCode : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <h1>
        {expiredOrInvalid === 'expired'
          ? 'Verification link expired'
          : expiredOrInvalid === 'invalid'
            ? 'Verification link invalid'
            : 'Verify your email address'}
      </h1>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
        {unsentCode ? 'No email service is set up here, so no email was sent. You can go on without it.' : expiredOrInvalid ? 'Send yourself a new email, and open the link in it.' : <>We sent an email{canonicalEmail && !canonicalEmail.endsWith('@unverified.invalid') ? <> to <strong>{canonicalEmail}</strong></> : null}. Open the link in it, then come back here. It can take a minute, and it may be in the spam folder.</>}
      </p>

      {unsentCode ? (
        <div data-testid="dev-verification-hint" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
          <Button variant="primary" disabled={submitting || isOffline} data-testid="dev-verify-now-btn" onClick={() => void onSubmitToken!(unsentCode)}>Continue</Button>
          <details className="cw-auth-details"><summary>Show the code</summary><code data-testid="dev-verification-code" style={{ fontSize: '12px', wordBreak: 'break-all' }}>{unsentCode}</code>
            <div><Button variant="ghost" disabled={submitting || isOffline} data-testid="resend-verification-btn" onClick={() => void onResend()}>Make a new code</Button></div></details>
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          data-testid="verification-status-message"
          style={{
            padding: '8px 10px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-bg-subtle)',
            fontSize: '13px',
            color: 'var(--cw-text-primary)'
          }}
        >
          {statusMessage}
        </div>
      ) : null}

      {unsentCode ? null : <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        {/* One button leads on. When the link was no good, that is a new email. */}
        {expiredOrInvalid ? null : (
          <Button variant="primary" disabled={submitting || isOffline} data-testid="recheck-verification-btn" onClick={() => void onRecheck()}>I opened the link, continue</Button>
        )}
        <Button variant={expiredOrInvalid ? 'primary' : 'secondary'} disabled={submitting || isOffline} data-testid="resend-verification-btn" onClick={() => void onResend()}>Send the email again</Button>
      </div>}
      {onSubmitToken && !unsentCode ? (
        <details className="cw-auth-details"><summary>The link does not open?</summary><form
          onSubmit={(e) => {
            e.preventDefault();
            const code = /[?&]verify=([^&\s]+)/.exec(tokenInput)?.[1];
            if (tokenInput.trim()) void onSubmitToken(code ? decodeURIComponent(code) : tokenInput.trim());
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}
        >
          <TextField
            label="Code from the email"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Paste the code or the whole link"
          />
          <Button type="submit" variant="secondary" disabled={submitting || isOffline || !tokenInput.trim()}>
            Use the code
          </Button>
        </form></details>
      ) : null}

      <div><Button variant="ghost" disabled={submitting} onClick={() => void onSignOut()}>Sign out</Button></div>
    </div>
  );
};

export const PasswordRecoveryView: React.FC<{
  mode: 'forgot' | 'reset';
  initialEmail?: string;
  resetTokenInvalid?: boolean;
  acknowledgedMessage?: string | null;
  errorMessage?: string | null;
  submitting?: boolean;
  isOffline?: boolean;
  onRequestReset: (email: string) => Promise<void>;
  onSubmitNewPassword: (newPassword: string) => Promise<void>;
  onBackToSignIn: () => void;
}> = ({
  mode,
  initialEmail = '',
  resetTokenInvalid = false,
  acknowledgedMessage = null,
  errorMessage = null,
  submitting = false,
  isOffline = false,
  onRequestReset,
  onSubmitNewPassword,
  onBackToSignIn
}) => {
  const [email, setEmail] = useState(initialEmail);
  const [newPassword, setNewPassword] = useState('');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <h1>
        {mode === 'forgot' ? 'Reset your password' : 'Choose a new password'}
      </h1>

      {mode === 'forgot' ? (
        <>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Write your email, and we send you a link to choose a new password. Did you sign up with Google, Microsoft or Apple? Then you have no password here: sign in with that button.
          </p>
          {acknowledgedMessage ? (
            <div
              role="status"
              data-testid="forgot-password-ack"
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--cw-radius-md)',
                background: 'var(--cw-bg-subtle)',
                fontSize: '13px'
              }}
            >
              {acknowledgedMessage}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!isOffline && !submitting) void onRequestReset(email.trim());
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
            >
              <EmailInput value={email} onChange={setEmail} />
              {errorMessage ? (
                <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
                  {errorMessage}
                </div>
              ) : null}
              <Button type="submit" variant="primary" disabled={submitting || isOffline} data-testid="forgot-submit-btn">
                {submitting ? 'Sending…' : 'Send the link'}
              </Button>
            </form>
          )}
        </>
      ) : resetTokenInvalid ? (
        <ContextualState
          kind="error"
          title="Reset link invalid or expired"
          message="This password reset link is no longer valid. Request a new password reset to continue."
        />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!isOffline && !submitting) void onSubmitNewPassword(newPassword);
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
        >
          <PasswordInput isNew id="cw-auth-new-password" label="New password" value={newPassword} onChange={setNewPassword} />
          {errorMessage ? (
            <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
              {errorMessage}
            </div>
          ) : null}
          <Button type="submit" variant="primary" disabled={submitting || isOffline} data-testid="reset-password-submit">
            {submitting ? 'Saving…' : 'Save new password'}
          </Button>
        </form>
      )}

      <div>
        <Button variant="ghost" onClick={onBackToSignIn}>
          Back to Sign in
        </Button>
      </div>
    </div>
  );
};

export const CreateOrganisationView: React.FC<{
  canonicalEmail: string;
  pendingInvitations: PreHomePendingInviteItem[];
  orgName: string;
  onOrgNameChange: (val: string) => void;
  onCreateOrganisation: () => Promise<void>;
  onAcceptPendingInvite: (inv: PreHomePendingInviteItem) => Promise<void>;
  onSignOut: () => Promise<void>;
  submitting?: boolean;
  isOffline?: boolean;
  errorMessage?: string | null;
}> = ({
  canonicalEmail,
  pendingInvitations,
  orgName,
  onOrgNameChange,
  onCreateOrganisation,
  onAcceptPendingInvite,
  onSignOut,
  submitting = false,
  isOffline = false,
  errorMessage = null
}) => {
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [ownStudio, setOwnStudio] = useState(false);
  /** Someone who was invited joins. Making a studio of their own is a second, separate wish. */
  const invited = pendingInvitations.length > 0 && !ownStudio;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isOffline) return;
    if (!orgName.trim()) {
      setFieldError('Enter a name.');
      return;
    }
    setFieldError(null);
    await onCreateOrganisation();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
        <h1>Get started</h1>
        <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{canonicalEmail}</span>
      </div>

      {isOffline ? (
        <ContextualState
          kind="unavailable"
          title="Connection required"
          message="Connect to the internet to go on."
        />
      ) : null}

      {pendingInvitations.length > 0 ? (
        <section
          aria-label="Pending Organisation invitations"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-2)',
            padding: 'var(--cw-space-3)',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-border-subtle)',
            background: 'var(--cw-bg-subtle)'
          }}
        >
          <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>You are invited to</h2>
          {pendingInvitations.map((inv) => (
            <div
              key={inv.invitationId}
              data-testid={`pending-invite-${inv.invitationId}`}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-3)' }}
            >
              <div>
                <div style={{ fontSize: '14px', fontWeight: 500 }}>{inv.orgName}</div>
              </div>
              <Button
                variant="primary"
                disabled={submitting || isOffline}
                data-testid={`accept-pending-invite-${inv.invitationId}`}
                onClick={() => void onAcceptPendingInvite(inv)}
              >
                Accept Invitation
              </Button>
            </div>
          ))}
        </section>
      ) : null}

      {invited && errorMessage ? <div role="alert" className="cw-auth-alert">{errorMessage}</div> : null}
      {invited ? <div><Button variant="ghost" data-testid="own-studio-btn" onClick={() => setOwnStudio(true)}>Make a studio of my own instead</Button></div> : (
      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }} noValidate>
        <TextField
          label="What is your studio called?"
          required
          value={orgName}
          disabled={submitting || isOffline}
          onChange={(e) => onOrgNameChange(e.target.value)}
          error={fieldError ?? undefined}
          hint={`Working alone? Use your own name. You can change it later. Free for ${LIFECYCLE_CONSTANTS.TRIAL_DURATION_DAYS} days, no payment card needed.`}
        />

        {errorMessage ? (
          <div
            role="alert"
            data-testid="create-org-error"
            style={{
              padding: '8px 10px',
              borderRadius: 'var(--cw-radius-md)',
              background: 'var(--cw-status-danger-bg)',
              color: 'var(--cw-status-danger-text)',
              fontSize: '13px'
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          disabled={submitting || isOffline}
          data-testid="create-org-submit"
        >
          {submitting ? 'Creating your studio…' : 'Create studio'}
        </Button>
      </form>
      )}

      {pendingInvitations.length ? null : (
        <p data-testid="join-instead" style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
          Does your studio use Creative Work OS already? Do not create it again. Ask a colleague to invite {canonicalEmail}, then open the link in that email.
        </p>
      )}

      <div>
        <Button variant="ghost" disabled={submitting} onClick={() => void onSignOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
};

export const InvitationAcceptanceView: React.FC<{
  status:
    | 'requires_auth'
    | 'eligible'
    | 'identity_mismatch'
    | 'already_active_other_org'
    | 'already_member'
    | 'unavailable';
  orgName?: string;
  invitedEmail?: string;
  signedInEmail?: string;
  orgLogoUrl?: string;
  inviterName?: string;
  desktopInvitationUrl?: string;
  onRetry?: () => void;
  message: string;
  submitting?: boolean;
  isOffline?: boolean;
  onAccept?: () => Promise<void>;
  onSwitchAccount?: () => Promise<void>;
  onSignIn?: () => void;
  onSignUp?: () => void;
  onContinueHome?: () => void;
}> = ({
  status,
  orgName,
  invitedEmail,
  signedInEmail,
  orgLogoUrl,
  inviterName,
  message,
  submitting = false,
  isOffline = false,
  onAccept,
  onSwitchAccount,
  onSignIn,
  onSignUp,
  onContinueHome,
  desktopInvitationUrl,
  onRetry
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="invitation-acceptance-view">
    <h1>
      {status === 'eligible' && orgName
        ? `Join ${orgName}`
        : status === 'identity_mismatch'
          ? 'Sign in with the invited account'
          : status === 'already_active_other_org'
            ? 'You are in another Organisation'
            : status === 'unavailable'
              ? 'Invitation unavailable'
              : 'You are invited'}
    </h1>

    <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>{message}</p>

    {status === 'eligible' && invitedEmail ? (
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 'var(--cw-radius-md)',
          background: 'var(--cw-bg-subtle)',
          fontSize: '13px'
        }}
      >
        {orgLogoUrl ? <img alt="" src={orgLogoUrl} width={40} height={40} style={{ objectFit: 'contain' }} /> : null}
        <div>
          <strong>Organisation:</strong> {orgName}
        </div>
        <div>
          <strong>Email:</strong> {invitedEmail}
        </div>
        <div style={{ color: 'var(--cw-text-secondary)', marginTop: '4px' }}>
          {inviterName ? `Invited by ${inviterName}. ` : ''}You join as a Member.
        </div>
      </div>
    ) : null}

    {status === 'identity_mismatch' && signedInEmail ? (
      <div style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>
        Currently signed in as: {signedInEmail}
      </div>
    ) : null}

    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
      {status === 'requires_auth' ? (
        <>
          {onSignIn ? (
            <Button variant="primary" onClick={onSignIn} data-testid="invite-signin-btn">
              Sign in
            </Button>
          ) : null}
          {onSignUp ? (
            <Button variant="secondary" onClick={onSignUp} data-testid="invite-signup-btn">
              Sign up
            </Button>
          ) : null}
        </>
      ) : null}

      {status === 'eligible' && onAccept ? (
        <Button
          variant="primary"
          disabled={submitting || isOffline}
          data-testid="accept-invitation-btn"
          onClick={() => void onAccept()}
        >
          {submitting ? 'Joining…' : 'Accept Invitation'}
        </Button>
      ) : null}

      {(status === 'identity_mismatch' || status === 'already_active_other_org') && onSwitchAccount ? (
        <Button
          variant="secondary"
          disabled={submitting}
          data-testid="switch-account-btn"
          onClick={() => void onSwitchAccount()}
        >
          Use another account
        </Button>
      ) : null}

      {(status === 'already_member' || status === 'already_active_other_org' || status === 'unavailable') &&
      onContinueHome ? (
        <Button variant="primary" onClick={onContinueHome} data-testid="invite-continue-btn">
          Continue
        </Button>
      ) : null}
      {onRetry ? <Button variant="secondary" onClick={onRetry}>Retry</Button> : null}
      {desktopInvitationUrl ? <a className="cw-auth-link" href={desktopInvitationUrl}>Open in Creative Work OS</a> : null}
    </div>
  </div>
);
