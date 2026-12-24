import React, { useRef, useState } from 'react';
import { AuthEntryIntent, AuthEntryMethod, LIFECYCLE_CONSTANTS } from '@cwos/domain';
import { Button } from '../components/Button';
import { GoogleIcon, MicrosoftIcon } from '../components/Icons';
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

/** Continuing is the agreement, so there is no box to tick (owner, 2026-12-24). Shown wherever an account can be made. */
const TermsStatement: React.FC<{ terms?: TermsDocumentLinks | null }> = ({ terms }) => {
  const document = (label: string, url?: string | null) =>
    url ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a> : label;
  return (
    <>
      By continuing, you accept the {document('Terms and Conditions', terms?.termsUrl)} and acknowledge the{' '}
      {document('Privacy Policy', terms?.privacyUrl)}.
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
      <p style={{ margin: 0, fontSize: '13px' }}><TermsStatement terms={terms} /></p>
      {terms?.termsUrl && terms.privacyUrl ? null : (
        <p data-testid="terms-not-published" style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
          The full text is not published in this version of the app.
        </p>
      )}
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
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [wrong, setWrong] = useState<{ email?: string; password?: string }>({});
  const form = useRef<HTMLFormElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isOffline) return;

    const trimmedEmail = email.trim();
    // Every mistake at once, each beside its own field.
    const found = {
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) ? {} : { email: trimmedEmail ? 'This is not a full email address, for example name@studio.com.' : 'Enter your email.' }),
      ...(!password ? { password: mode === 'signin' ? 'Enter your password.' : 'Choose a password.' } : mode === 'signup' && password.length < 8 ? { password: 'Use at least 8 characters.' } : {})
    };
    setWrong(found);
    if (found.email || found.password) {
      form.current?.querySelector<HTMLElement>(found.email ? 'input[type="email"]' : '#cw-auth-password')?.focus();
      return;
    }
    if (mode === 'signin') {
      await onSubmitEmailSignIn(trimmedEmail, password);
    } else {
      await onSubmitEmailSignUp({
        email: trimmedEmail,
        password,
        displayName: displayName.trim() || undefined,
        termsAccepted: true,
        privacyAcknowledged: true,
        marketingOptIn
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
        Your studio’s Projects, files, Tasks and Meetings in one place. Your files stay in your own storage.
      </p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--cw-space-2)' }}>
        <h1>
          {mode === 'signin' ? 'Sign in' : 'Create your account'}
        </h1>
        <SegmentedControl
          ariaLabel="Authentication mode"
          value={mode}
          onChange={(nextMode) => {
            setWrong({});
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
          Someone invited you. Use the email address the invitation was sent to.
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
          Sign in to open the page you were sent.
        </div>
      ) : null}

      {isOffline ? (
        <ContextualState
          kind="unavailable"
          title="You are offline"
          message="Connect to the internet to sign in or sign up."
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
            Finish signing in in your browser. This window then continues by itself.
          </p>
          {onCancelPendingBrowserAuth ? (
            <div>
              <Button variant="secondary" onClick={onCancelPendingBrowserAuth}>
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
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}><GoogleIcon size={16} />{mode === 'signin' ? 'Continue with Google' : 'Sign up with Google'}</span>
        </Button>
        <Button
          variant="secondary"
          disabled={submitting || isOffline}
          data-testid="auth-provider-microsoft"
          onClick={() => onProviderContinue('microsoft')}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}><MicrosoftIcon size={16} />{mode === 'signin' ? 'Continue with Microsoft' : 'Sign up with Microsoft'}</span>
        </Button>
      </div>

      <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-muted)' }}>
        {mode === 'signup' ? <span data-testid="signup-terms" style={{ color: 'var(--cw-text-secondary)' }}><TermsStatement terms={terms} />{' '}</span> : null}
        We only see who you are, not your mail, calendar or storage.
      </p>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', color: 'var(--cw-text-muted)', fontSize: '12px' }}>
        <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--cw-border-subtle)' }} />
        <span>or use email</span>
        <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--cw-border-subtle)' }} />
      </div>

      <form ref={form} onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }} noValidate>
        {mode === 'signup' ? (
          <TextField
            label="Your name (optional)"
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
          error={wrong.email}
          onChange={(e) => { onEmailChange(e.target.value); setWrong((now) => ({ ...now, email: undefined })); }}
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
            status={wrong.password ? 'error' : undefined}
            aria-invalid={wrong.password ? true : undefined}
            aria-describedby={wrong.password || mode === 'signup' ? 'cw-auth-password-note' : undefined}
            onChange={(e) => { setPassword(e.target.value); setWrong((now) => ({ ...now, password: undefined })); }}
          />
          {wrong.password ? <span id="cw-auth-password-note" role="alert" style={{ fontSize: '12px', color: 'var(--cw-status-danger-text)' }}>{wrong.password}</span>
            : mode === 'signup' ? <span id="cw-auth-password-note" style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>At least 8 characters</span> : null}
        </div>

        {mode === 'signup' ? (
          <Checkbox data-testid="signup-marketing-checkbox" checked={marketingOptIn} disabled={submitting || isOffline} onChange={(e) => setMarketingOptIn(e.target.checked)} style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Send me product news (optional)
          </Checkbox>
        ) : null}

        {errorMessage ? (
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
            {errorMessage}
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
          <AntButton type="link" disabled={submitting || isOffline} data-testid="forgot-password-link" onClick={onForgotPassword} style={{ alignSelf: 'flex-start', padding: 0 }}>
            Forgot password?
          </AntButton>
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
      <h1>
        {expiredOrInvalid === 'expired'
          ? 'Verification link expired'
          : expiredOrInvalid === 'invalid'
            ? 'Verification link invalid'
            : 'Verify your email address'}
      </h1>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
        Confirm your email first. Then you can make or join an Organisation.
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
      <h1>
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
          {submitting ? 'Creating Organisation...' : 'Create Organisation'}
        </Button>
      </form>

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
    <h1>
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
