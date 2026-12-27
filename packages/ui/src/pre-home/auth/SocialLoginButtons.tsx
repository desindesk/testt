import React from 'react';
import { Button } from 'antd';
import type { AuthEntryIntent, AuthEntryMethod } from '@cwos/domain';
import { AppleIcon, GoogleIcon, MicrosoftIcon } from '../../components/Icons';

const PROVIDERS = [['google', 'Google', GoogleIcon], ['microsoft', 'Microsoft', MicrosoftIcon], ['apple', 'Apple', AppleIcon]] as const;

export const SocialLoginButtons: React.FC<{ mode: AuthEntryIntent; disabled: boolean; onContinue: (method: AuthEntryMethod) => void }> = ({ mode, disabled, onContinue }) => (
  <>
    <div className="cw-auth-or"><span>or continue with</span></div>
    <div className={`cw-auth-providers cw-auth-providers-${mode}`}>
      {PROVIDERS.map(([id, name, Icon]) => (
        <Button key={id} block disabled={disabled} data-testid={`auth-provider-${id}`} icon={<Icon size={14} />} onClick={() => onContinue(id)}>
          <span><span className="cw-auth-with">{mode === 'signin' ? 'Continue' : 'Sign up'} with </span>{name}</span>
        </Button>
      ))}
    </div>
  </>
);
