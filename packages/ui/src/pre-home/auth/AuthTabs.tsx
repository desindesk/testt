import React from 'react';
import type { AuthEntryIntent } from '@cwos/domain';
import { SegmentedControl } from '../../components/SegmentedControl';

export const AuthTabs: React.FC<{ mode: AuthEntryIntent; onChange: (mode: AuthEntryIntent) => void }> = ({ mode, onChange }) => (
  <SegmentedControl className="cw-auth-tabs" ariaLabel="Sign in or sign up" value={mode} onChange={onChange}
    options={[{ id: 'signin', label: 'Sign in', testId: 'entry-tab-signin' }, { id: 'signup', label: 'Sign up', testId: 'entry-tab-signup' }]} />
);
