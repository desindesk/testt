import React, { useState } from 'react';
import { Input } from 'antd';
import { HideIcon, PreviewIcon } from '../../components/Icons';

/** A password with an eye that shows and hides it. The rule stands under it while someone chooses a new one. */
export const PasswordInput: React.FC<{
  value: string; onChange: (value: string) => void; label?: string; isNew?: boolean; disabled?: boolean; error?: string; aside?: React.ReactNode; id?: string;
}> = ({ value, onChange, label = 'Password', isNew, disabled, error, aside, id = 'cw-auth-password' }) => {
  const [shown, setShown] = useState(false);
  /** Stays once it was shown. If it went with the focus, the button below would move away from under the pointer. */
  const [begun, setBegun] = useState(false);
  const rule = isNew && !error && begun && value.length < 8;
  return (
    <div className="cw-auth-field">
      <div className="cw-auth-label"><label htmlFor={id}>{label}<span aria-hidden="true"> *</span></label>{aside}</div>
      <Input id={id} type={shown ? 'text' : 'password'} required placeholder="Enter your password" autoComplete={isNew ? 'new-password' : 'current-password'} value={value} disabled={disabled}
        status={error ? 'error' : undefined} aria-invalid={error ? true : undefined} aria-describedby={error || rule ? `${id}-note` : undefined}
        onFocus={() => setBegun(true)} onChange={(event) => onChange(event.target.value)}
        suffix={(
          <button type="button" className="cw-auth-eye" aria-label={shown ? 'Hide the characters' : 'Show the characters'} aria-pressed={shown} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => setShown(!shown)}>
            {shown ? <HideIcon size={14} /> : <PreviewIcon size={14} />}
          </button>
        )} />
      {error ? <span id={`${id}-note`} role="alert" className="cw-auth-error">{error}</span> : rule ? <span id={`${id}-note`} className="cw-auth-note">At least 8 characters</span> : null}
    </div>
  );
};
