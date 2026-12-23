import React, { useState } from 'react';
import { AuthEntryIntent, AuthEntryMethod, LIFECYCLE_CONSTANTS } from '@cwos/domain';
import { Button } from '../components/Button';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { SegmentedControl } from '../components/SegmentedControl';
import { ContextualState } from '../components/StructureAndForms';
import { Checkbox, Input, Button as AntButton } from 'antd';

export interface PreHomePendingInviteItem {
  invitationId: string;
  orgId: string;
  orgName: string;
  invitedEmail: string;
  expiresAt: string;
}

export interface PreHomeShellProps {
  isOffline?: boolean;
  children: React.ReactNode;
}

/**
 * Calm, neutral Pre-Home layout distinct from authenticated Workspace chrome.
 * Exposes ZERO workspace navigation headers, sidebars, or confidential Organisation data.
 */
export const PreHomeShell: React.FC<PreHomeShellProps> = ({ isOffline, children }) => (
  <div
    style={{
      minHeight: '100vh',
      background: 'var(--cw-bg-canvas)',
      color: 'var(--cw-text-primary)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 'var(--cw-space-6)'
    }}
  >
    <main
      aria-label="Creative Work OS Entry"
      style={{
        width: '100%',
        maxWidth: '440px',
        background: 'var(--cw-bg-surface)',
        border: '1px solid var(--cw-border-subtle)',
        borderRadius: 'var(--cw-radius-lg)',
        boxShadow: 'var(--cw-shadow-sm)',
        padding: 'var(--cw-space-6)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--cw-space-4)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
        <span style={{ fontSize: '15px', fontWeight: 600, letterSpacing: '-0.01em' }}>
          Creative Work OS
        </span>
        {isOffline ? (
          <StatusPill tone="warning">
            <span data-testid="prehome-offline-badge">Offline</span>
          </StatusPill>
        ) : null}
      </div>
      {children}
    </main>
  </div>
);

export interface AuthEntryViewProps {
  mode: AuthEntryIntent;
  email: string;
  onEmailChange: (value: string) => void;
  onSwitchMode: (nextMode: AuthEntryIntent) => void;
  onProviderContinue: (method: AuthEntryMethod) => void;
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
  awaitingBrowserAuth?: boolean;
  submitting?: boolean;
  isOffline?: boolean;
  hasPreservedInvite?: boolean;
  hasPreservedDeepLink?: boolean;
  errorMessage?: string | null;
  terms?: TermsDocumentLinks | null;
}

export interface TermsDocumentLinks {
  termsUrl: string | null;
  privacyUrl: string | null;
}

const TermsStatement: React.FC<{ terms?: TermsDocumentLinks | null }> = ({ terms }) => {
  const document = (label: string, url?: string | null) =>
    url ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a> : label;
  return (
    <>
      I accept the {document('Terms and Conditions', terms?.termsUrl)} and acknowledge the{' '}
      {document('Privacy Policy', terms?.privacyUrl)}.
    </>
  );
};

/** Asked once per terms version, before anything in the workspace opens. */
export const TermsAcceptanceView: React.FC<{
  canonicalEmail: string;
  terms?: TermsDocumentLinks | null;
  submitting?: boolean;
  isOffline?: boolean;
  errorMessage?: string | null;
  onAccept: () => Promise<void>;
  onDecline: () => Promise<void>;
}> = ({ canonicalEmail, terms, submitting = false, isOffline = false, errorMessage = null, onAccept, onDecline }) => {
  const [accepted, setAccepted] = useState(false);
  const [missing, setMissing] = useState(false);
  const error = missing ? 'Tick the box to accept, or choose Decline and sign out.' : errorMessage;
  return (
    <form
      noValidate
      data-testid="terms-acceptance-view"
      onSubmit={(e) => {
        e.preventDefault();
        if (!accepted) setMissing(true);
        else void onAccept();
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
    >
      <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Terms and Conditions</h1>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
        Signed in as {canonicalEmail}. Please read and accept these before your workspace opens. You are asked once for each version.
      </p>
      {terms?.termsUrl && terms.privacyUrl ? null : (
        <p data-testid="terms-not-published" style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
          The full text is not published in this version of the app.
        </p>
      )}
      <Checkbox
        data-testid="terms-acceptance-checkbox"
        checked={accepted}
        disabled={submitting || isOffline}
        aria-invalid={missing}
        aria-describedby={error ? 'cw-terms-error' : undefined}
        onChange={(e) => {
          setAccepted(e.target.checked);
          setMissing(false);
        }}
      >
        <TermsStatement terms={terms} />
      </Checkbox>
      {isOffline ? <p role="status" style={{ margin: 0, fontSize: '13px' }}>Connect to the internet to accept.</p> : null}
      {error ? (
        <div id="cw-terms-error" role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>{error}</div>
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
        <Button type="submit" variant="primary" disabled={submitting || isOffline} data-testid="terms-accept-btn">
          {submitting ? 'Saving...' : 'Accept and continue'}
        </Button>
        <Button variant="secondary" disabled={submitting} data-testid="terms-decline-btn" onClick={() => void onDecline()}>
          Decline and sign out
        </Button>
      </div>
    </form>
  );
};

export const AuthEntryView: React.FC<AuthEntryViewProps> = ({
  mode,
  email,
  onEmailChange,
  onSwitchMode,
  onProviderContinue,
  onSubmitEmailSignIn,
  onSubmitEmailSignUp,
  onForgotPassword,
  onCancelPendingBrowserAuth,
  awaitingBrowserAuth = false,
  submitting = false,
  isOffline = false,
  hasPreservedInvite = false,
  hasPreservedDeepLink = false,
  errorMessage = null,
  terms = null
}) => {
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsPrivacyAccepted, setTermsPrivacyAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isOffline) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setValidationError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setValidationError('Password is required.');
      return;
    }
    if (mode === 'signup') {
      if (password.length < 8) {
        setValidationError('Password must be at least 8 characters.');
        return;
      }
      if (!termsPrivacyAccepted) {
        setValidationError('Accept the Terms and Conditions and acknowledge the Privacy Policy to continue.');
        return;
      }
    }

    setValidationError(null);
    if (mode === 'signin') {
      await onSubmitEmailSignIn(trimmedEmail, password);
    } else {
      await onSubmitEmailSignUp({
        email: trimmedEmail,
        password,
        displayName: displayName.trim() || undefined,
        termsAccepted: termsPrivacyAccepted,
        privacyAcknowledged: termsPrivacyAccepted,
        marketingOptIn
      });
    }
  };

  const displayError = validationError ?? errorMessage;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--cw-space-2)' }}>
        <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
          {mode === 'signin' ? 'Sign in' : 'Create your account'}
        </h1>
        <SegmentedControl
          ariaLabel="Authentication mode"
          size="sm"
          value={mode}
          onChange={(nextMode) => {
            setValidationError(null);
            onSwitchMode(nextMode);
          }}
          options={[
            { id: 'signin', label: 'Sign in', testId: 'entry-tab-signin' },
            { id: 'signup', label: 'Sign up', testId: 'entry-tab-signup' }
          ]}
        />
      </div>

      {hasPreservedInvite ? (
        <div
          data-testid="preserved-invite-notice"
          style={{
            padding: '8px 10px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-bg-subtle)',
            fontSize: '12px',
            color: 'var(--cw-text-secondary)'
          }}
        >
          Sign in or create an account with your invited verified email address to review this invitation.
        </div>
      ) : hasPreservedDeepLink ? (
        <div
          data-testid="preserved-deeplink-notice"
          style={{
            padding: '8px 10px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-bg-subtle)',
            fontSize: '12px',
            color: 'var(--cw-text-secondary)'
          }}
        >
          Sign in to continue to your requested Creative Work OS destination.
        </div>
      ) : null}

      {isOffline ? (
        <ContextualState
          kind="unavailable"
          title="You are offline"
          message="Signing in, creating an account, verifying email, or joining an Organisation requires connectivity."
        />
      ) : null}

      {awaitingBrowserAuth ? (
        <div
          data-testid="awaiting-browser-auth"
          style={{
            padding: 'var(--cw-space-3)',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-border-subtle)',
            background: 'var(--cw-bg-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-2)'
          }}
        >
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Complete authentication in your system browser to continue into Creative Work OS.
          </p>
          {onCancelPendingBrowserAuth ? (
            <div>
              <Button variant="secondary" size="sm" onClick={onCancelPendingBrowserAuth}>
                Cancel browser sign-in
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <Button
          variant="secondary"
          disabled={submitting || isOffline}
          data-testid="auth-provider-google"
          onClick={() => onProviderContinue('google')}
        >
          {mode === 'signin' ? 'Continue with Google' : 'Sign up with Google'}
        </Button>
        <Button
          variant="secondary"
          disabled={submitting || isOffline}
          data-testid="auth-provider-microsoft"
          onClick={() => onProviderContinue('microsoft')}
        >
          {mode === 'signin' ? 'Continue with Microsoft' : 'Sign up with Microsoft'}
        </Button>
      </div>

      <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-muted)' }}>
        Signing in verifies your identity only and never authorises Gmail, Outlook, Drive, OneDrive, or Calendars.
      </p>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', color: 'var(--cw-text-muted)', fontSize: '12px' }}>
        <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--cw-border-subtle)' }} />
        <span>or use email</span>
        <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--cw-border-subtle)' }} />
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }} noValidate>
        {mode === 'signup' ? (
          <TextField
            label="Your name"
            autoComplete="name"
            maxLength={120}
            value={displayName}
            disabled={submitting || isOffline}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        ) : null}

        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          disabled={submitting || isOffline}
          onChange={(e) => onEmailChange(e.target.value)}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label htmlFor="cw-auth-password" style={{ fontSize: '13px', fontWeight: 500 }}>
              Password *
            </label>
            <AntButton type="text" aria-pressed={showPassword} onClick={() => setShowPassword((prev) => !prev)}>
              {showPassword ? 'Hide' : 'Show'}
            </AntButton>
          </div>
          <Input
            id="cw-auth-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            value={password}
            disabled={submitting || isOffline}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {mode === 'signup' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)', fontSize: '12px' }}>
            <Checkbox data-testid="signup-terms-checkbox" checked={termsPrivacyAccepted} disabled={submitting || isOffline} onChange={(e) => setTermsPrivacyAccepted(e.target.checked)} style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'flex-start', color: 'var(--cw-text-primary)' }}><span>
                <TermsStatement terms={terms} />
              </span></Checkbox>
            <Checkbox data-testid="signup-marketing-checkbox" checked={marketingOptIn} disabled={submitting || isOffline} onChange={(e) => setMarketingOptIn(e.target.checked)} style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'flex-start', color: 'var(--cw-text-secondary)' }}><span>
                Send optional product announcements and updates.
              </span></Checkbox>
          </div>
        ) : null}

        {displayError ? (
          <div
            role="alert"
            data-testid="auth-error-alert"
            style={{
              padding: '8px 10px',
              borderRadius: 'var(--cw-radius-md)',
              background: 'var(--cw-status-danger-bg)',
              color: 'var(--cw-status-danger-text)',
              border: '1px solid var(--cw-status-danger-border)',
              fontSize: '13px'
            }}
          >
            {displayError}
          </div>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          disabled={submitting || isOffline}
          data-testid="auth-email-submit"
        >
          {submitting
            ? mode === 'signin'
              ? 'Signing in...'
              : 'Creating account...'
            : mode === 'signin'
              ? 'Sign in'
              : 'Create account'}
        </Button>

        {mode === 'signin' ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button
              variant="ghost"
              size="sm"
              disabled={submitting || isOffline}
              data-testid="forgot-password-link"
              onClick={onForgotPassword}
            >
              Forgot password?
            </Button>
          </div>
        ) : null}
      </form>
    </div>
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
        {expiredOrInvalid === 'expired'
          ? 'Verification link expired'
          : expiredOrInvalid === 'invalid'
            ? 'Verification link invalid'
            : 'Verify your email address'}
      </h1>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
        Account creation requires a verified canonical email before you can create or join an Organisation.
        {canonicalEmail && !canonicalEmail.endsWith('@unverified.invalid')
          ? ` Current email: ${canonicalEmail}`
          : ''}
      </p>

      {devVerificationCode ? (
        <div
          data-testid="dev-verification-hint"
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-status-neutral-border)',
            background: 'var(--cw-status-neutral-bg)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            fontSize: '12px'
          }}
        >
          <strong>Local dev preview (no external email provider configured)</strong>
          <code data-testid="dev-verification-code" style={{ wordBreak: 'break-all' }}>
            {devVerificationCode}
          </code>
          {onSubmitToken ? (
            <div>
              <Button
                size="sm"
                variant="secondary"
                disabled={submitting || isOffline}
                data-testid="dev-verify-now-btn"
                onClick={() => void onSubmitToken(devVerificationCode)}
              >
                Verify now (local dev)
              </Button>
            </div>
          ) : null}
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

      {onSubmitToken ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (tokenInput.trim()) void onSubmitToken(tokenInput.trim());
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}
        >
          <TextField
            label="Verification token"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Paste verification code from email link"
          />
          <Button type="submit" variant="primary" disabled={submitting || isOffline || !tokenInput.trim()}>
            Verify email
          </Button>
        </form>
      ) : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
        <Button
          variant="primary"
          disabled={submitting || isOffline}
          data-testid="resend-verification-btn"
          onClick={() => void onResend()}
        >
          Resend verification email
        </Button>
        <Button
          variant="secondary"
          disabled={submitting || isOffline}
          data-testid="recheck-verification-btn"
          onClick={() => void onRecheck()}
        >
          I&apos;ve verified — continue
        </Button>
        <Button variant="ghost" disabled={submitting} onClick={() => void onSignOut()}>
          Sign out
        </Button>
      </div>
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
      <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
        {mode === 'forgot' ? 'Reset your password' : 'Choose a new password'}
      </h1>

      {mode === 'forgot' ? (
        <>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Enter your email to request password recovery for an email and password account. Accounts using only Google or Microsoft sign-in recover through Google or Microsoft directly.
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
              <TextField
                label="Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {errorMessage ? (
                <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
                  {errorMessage}
                </div>
              ) : null}
              <Button type="submit" variant="primary" disabled={submitting || isOffline} data-testid="forgot-submit-btn">
                {submitting ? 'Submitting...' : 'Request password reset'}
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
          <TextField
            label="New password"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="At least 8 characters. Resetting your password preserves your Organisation access."
          />
          {errorMessage ? (
            <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
              {errorMessage}
            </div>
          ) : null}
          <Button type="submit" variant="primary" disabled={submitting || isOffline} data-testid="reset-password-submit">
            {submitting ? 'Updating password...' : 'Reset password'}
          </Button>
        </form>
      )}

      <div>
        <Button variant="ghost" size="sm" onClick={onBackToSignIn}>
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isOffline) return;
    if (!orgName.trim()) {
      setFieldError('Enter an Organisation name.');
      return;
    }
    setFieldError(null);
    await onCreateOrganisation();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
        <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Get started</h1>
        <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{canonicalEmail}</span>
      </div>

      {isOffline ? (
        <ContextualState
          kind="unavailable"
          title="Connection required"
          message="Creating or joining an Organisation requires connectivity."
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
          <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>Pending invitations</h2>
          {pendingInvitations.map((inv) => (
            <div
              key={inv.invitationId}
              data-testid={`pending-invite-${inv.invitationId}`}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-3)' }}
            >
              <div>
                <div style={{ fontSize: '14px', fontWeight: 500 }}>{inv.orgName}</div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                  Invited email: {inv.invitedEmail}
                </div>
              </div>
              <Button
                variant="primary"
                size="sm"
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

      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }} noValidate>
        <TextField
          label="Organisation name"
          required
          value={orgName}
          disabled={submitting || isOffline}
          onChange={(e) => onOrgNameChange(e.target.value)}
          error={fieldError ?? undefined}
          hint={`Studio, practice, company or team name. ${LIFECYCLE_CONSTANTS.TRIAL_DURATION_DAYS}-day full trial. No payment card required.`}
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
          {submitting ? 'Creating Organisation...' : 'Create Organisation'}
        </Button>
      </form>

      <div>
        <Button variant="ghost" size="sm" disabled={submitting} onClick={() => void onSignOut()}>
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
  message,
  submitting = false,
  isOffline = false,
  onAccept,
  onSwitchAccount,
  onSignIn,
  onSignUp,
  onContinueHome
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="invitation-acceptance-view">
    <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
      {status === 'eligible' && orgName
        ? `Join ${orgName}`
        : status === 'identity_mismatch'
          ? 'Sign in with the invited account'
          : status === 'already_active_other_org'
            ? 'Active Organisation conflict'
            : status === 'unavailable'
              ? 'Invitation unavailable'
              : 'Organisation invitation'}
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
        <div>
          <strong>Organisation:</strong> {orgName}
        </div>
        <div>
          <strong>Verified email:</strong> {invitedEmail}
        </div>
        <div style={{ color: 'var(--cw-text-secondary)', marginTop: '4px' }}>
          You will join as Member.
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
          {submitting ? 'Joining...' : 'Accept Invitation'}
        </Button>
      ) : null}

      {(status === 'identity_mismatch' || status === 'already_active_other_org') && onSwitchAccount ? (
        <Button
          variant="secondary"
          disabled={submitting}
          data-testid="switch-account-btn"
          onClick={() => void onSwitchAccount()}
        >
          Sign out / Switch account
        </Button>
      ) : null}

      {(status === 'already_member' || status === 'already_active_other_org' || status === 'unavailable') &&
      onContinueHome ? (
        <Button variant="primary" onClick={onContinueHome} data-testid="invite-continue-btn">
          Continue
        </Button>
      ) : null}
    </div>
  </div>
);
