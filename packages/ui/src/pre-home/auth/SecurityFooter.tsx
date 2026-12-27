import React from 'react';
import { ArrowLeft, ShieldIcon } from '../../components/Icons';

export const SecurityFooter: React.FC<{ onBack?: () => void }> = ({ onBack }) => (
  <footer className="cw-auth-footer">
    <p><ShieldIcon size={14} /><span>Signing in only tells us who you are. It does not let us into your email, files or calendar.</span></p>
    {onBack ? <button type="button" className="cw-auth-back" aria-label="Back" title="Back" data-testid="auth-back" onClick={onBack}><ArrowLeft size={13} /></button> : null}
  </footer>
);

/** What the service said, for the whole form. */
export const AuthError: React.FC<{ children: string | null }> = ({ children }) => (children ? <div role="alert" data-testid="auth-error-alert" className="cw-auth-alert">{children}</div> : null);
