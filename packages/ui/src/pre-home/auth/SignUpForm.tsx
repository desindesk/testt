import React, { useState } from 'react';
import { Button, Checkbox, Input } from 'antd';
import { EmailInput } from './EmailInput';
import { PasswordInput } from './PasswordInput';
import { useEntryForm, type EntryFormProps } from './entryForm';
import { AuthError } from './SecurityFooter';

export interface SignUpDetails {
  email: string;
  password: string;
  displayName?: string;
  termsAccepted: boolean;
  privacyAcknowledged: boolean;
  marketingOptIn: boolean;
}

export const SignUpForm: React.FC<EntryFormProps & { onSubmit: (details: SignUpDetails) => Promise<void>; statement: React.ReactNode }> = (props) => {
  const { submitting, isOffline, errorMessage, onSubmit, statement } = props;
  const [name, setName] = useState('');
  const [updates, setUpdates] = useState(false);
  // Creating the account is the agreement. The statement above the button says so, and the server records which version was shown.
  const entry = useEntryForm(props, true, (email, password) => onSubmit({ email, password, displayName: name.trim() || undefined, termsAccepted: true, privacyAcknowledged: true, marketingOptIn: updates }));
  const off = submitting || isOffline;
  return (
    <form ref={entry.form} className="cw-auth-form" noValidate onSubmit={(event) => void entry.submit(event)}>
      <div className="cw-auth-field">
        <div className="cw-auth-label"><label htmlFor="cw-auth-name">Full name</label></div>
        <Input id="cw-auth-name" placeholder="Enter your name" autoComplete="name" maxLength={120} value={name} disabled={off} onChange={(event) => setName(event.target.value)} />
      </div>
      <EmailInput value={props.email} onChange={entry.setEmail} disabled={off} error={entry.wrong.email} />
      <PasswordInput isNew value={entry.password} onChange={entry.setPassword} disabled={off} error={entry.wrong.password} />
      <Checkbox data-testid="signup-marketing-checkbox" checked={updates} disabled={off} onChange={(event) => setUpdates(event.target.checked)}>Send me optional product updates.</Checkbox>
      {statement}
      <AuthError>{errorMessage}</AuthError>
      <Button type="primary" htmlType="submit" block loading={submitting} disabled={isOffline} data-testid="auth-email-submit">{submitting ? 'Creating account…' : 'Create account'}</Button>
    </form>
  );
};
