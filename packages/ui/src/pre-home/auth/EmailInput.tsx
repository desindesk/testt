import React from 'react';
import { Input } from 'antd';

export const EmailInput: React.FC<{ value: string; onChange: (value: string) => void; disabled?: boolean; error?: string }> = ({ value, onChange, disabled, error }) => (
  <div className="cw-auth-field">
    <div className="cw-auth-label"><label htmlFor="cw-auth-email">Email address<span aria-hidden="true"> *</span></label></div>
    <Input id="cw-auth-email" type="email" required placeholder="Enter your email" autoComplete="email" value={value} disabled={disabled} status={error ? 'error' : undefined}
      aria-invalid={error ? true : undefined} aria-describedby={error ? 'cw-auth-email-note' : undefined} onChange={(event) => onChange(event.target.value)} />
    {error ? <span id="cw-auth-email-note" role="alert" className="cw-auth-error">{error}</span> : null}
  </div>
);
