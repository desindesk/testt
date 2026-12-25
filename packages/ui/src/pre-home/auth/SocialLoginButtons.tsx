import React from 'react';
import { Button } from 'antd';
import type { AuthEntryIntent, AuthEntryMethod } from '@cwos/domain';
import { GoogleIcon } from '../../components/Icons';

const PROVIDERS = [['google', 'Google'], ['microsoft', 'Microsoft'], ['apple', 'Apple']] as const;

export const SocialLoginButtons: React.FC<{ mode: AuthEntryIntent; disabled: boolean; onContinue: (method: AuthEntryMethod) => void }> = ({ mode, disabled, onContinue }) => (
  <>
    <div className="cw-auth-or"><span>or continue with</span></div>
    <div className="cw-auth-providers">
      {PROVIDERS.map(([id, name]) => (
        <Button key={id} block disabled={disabled} data-testid={`auth-provider-${id}`} icon={id === 'google' ? <GoogleIcon size={14} /> : undefined} onClick={() => onContinue(id)}>
          {mode === 'signin' ? 'Continue' : 'Sign up'} with {name}
        </Button>
      ))}
    </div>
  </>
);
