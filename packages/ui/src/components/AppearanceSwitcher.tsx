import React from 'react';
import { AppearanceMode } from '../tokens/tokens';
import { MonitorIcon, MoonIcon, SunIcon } from './Icons';
import { SegmentedControl } from './SegmentedControl';

const OPTIONS: Array<{ id: AppearanceMode; label: string; icon: React.ReactNode }> = [
  { id: 'light', label: 'Light', icon: <SunIcon size={15} /> },
  { id: 'dark', label: 'Dark', icon: <MoonIcon size={15} /> },
  { id: 'system', label: 'System Default', icon: <MonitorIcon size={15} /> }
];

export interface AppearanceSwitcherProps {
  value: AppearanceMode;
  onChange: (mode: AppearanceMode) => void;
}

/** Light · Dark · System Default on the Profile page, as an Ant Design Segmented radio group. */
export const AppearanceSwitcher: React.FC<AppearanceSwitcherProps> = ({ value, onChange }) => (
  <SegmentedControl<AppearanceMode>
    mode="group"
    ariaLabel="Appearance"
    testId="profile-appearance-switcher"
    value={value}
    onChange={onChange}
    options={OPTIONS.map((opt) => ({
      id: opt.id,
      testId: `appearance-option-${opt.id}`,
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {opt.icon}
          {opt.label}
        </span>
      )
    }))}
  />
);
