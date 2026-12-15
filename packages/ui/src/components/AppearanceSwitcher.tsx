import React from 'react';
import { AppearanceMode } from '../tokens/tokens';
import { MonitorIcon, MoonIcon, SunIcon } from './Icons';

const OPTIONS: Array<{ id: AppearanceMode; label: string; icon: React.ReactNode }> = [
  { id: 'light', label: 'Light', icon: <SunIcon size={15} /> },
  { id: 'dark', label: 'Dark', icon: <MoonIcon size={15} /> },
  { id: 'system', label: 'System Default', icon: <MonitorIcon size={15} /> },
];

export interface AppearanceSwitcherProps {
  value: AppearanceMode;
  onChange: (mode: AppearanceMode) => void;
}

/**
 * Direct segmented appearance switcher for the Profile page (Light · Dark · System Default).
 */
export const AppearanceSwitcher: React.FC<AppearanceSwitcherProps> = ({ value, onChange }) => (
  <div
    className="cw-theme-segment"
    role="group"
    aria-label="Appearance"
    data-testid="profile-appearance-switcher"
  >
    {OPTIONS.map((opt) => {
      const selected = value === opt.id;
      return (
        <button
          key={opt.id}
          type="button"
          className="cw-theme-segment-btn"
          data-testid={`appearance-option-${opt.id}`}
          aria-pressed={selected}
          onClick={() => onChange(opt.id)}
        >
          {opt.icon}
          <span>{opt.label}</span>
        </button>
      );
    })}
  </div>
);
