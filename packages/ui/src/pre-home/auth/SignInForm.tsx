import React from 'react';
import { Button } from 'antd';
import { EmailInput } from './EmailInput';
import { PasswordInput } from './PasswordInput';
import { useEntryForm, type EntryFormProps } from './entryForm';
import { AuthError } from './SecurityFooter';

export const SignInForm: React.FC<EntryFormProps & { onSubmit: (email: string, password: string) => Promise<void>; onForgotPassword: () => void }> = (props) => {
  const { submitting, isOffline, errorMessage, onSubmit, onForgotPassword } = props;
  const entry = useEntryForm(props, false, onSubmit);
  const off = submitting || isOffline;
  return (
    <form ref={entry.form} className="cw-auth-form" noValidate onSubmit={(event) => void entry.submit(event)}>
      <EmailInput value={props.email} onChange={entry.setEmail} disabled={off} error={entry.wrong.email} />
      <PasswordInput value={entry.password} onChange={entry.setPassword} disabled={off} error={entry.wrong.password}
        aside={<button type="button" className="cw-auth-link" disabled={off} data-testid="forgot-password-link" onClick={onForgotPassword}>Forgot password?</button>} />
      <AuthError>{errorMessage}</AuthError>
      <Button type="primary" htmlType="submit" block loading={submitting} disabled={isOffline} data-testid="auth-email-submit">{submitting ? 'Signing in…' : 'Sign in'}</Button>
    </form>
  );
};
