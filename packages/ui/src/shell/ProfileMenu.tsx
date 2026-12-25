import React from 'react';
import { Avatar } from 'antd';
import { ChevronDown, ChevronUp, HelpIcon, MonitorIcon, MoonIcon, ProfileIcon, ProfileSettingsIcon, SignOutIcon, SunIcon } from '../components/Icons';
import { PopoverMenu } from '../components/Overlays';
import type { AppearanceMode } from '../design-system/appearance';

export interface ProfileMenuProps {
  userAvatarUrl?: string | null;
  userDisplayName: string;
  userProviderIdentity?: string | null;
  userEmail: string;
  appearance?: AppearanceMode;
  onChangeAppearance?: (mode: AppearanceMode) => void;
  onOpenProfile: () => void;
  onOpenSettings?: () => void;
  onOpenHelp: () => void;
  onSignOut: () => void;
  /** Home shows the photo alone. */
  compact?: boolean;
}

function resolveUserIdentityLabel(displayName: string, providerIdentity: string | null | undefined, email: string): string {
  const trimmedName = displayName.trim();
  const trimmedEmail = email.trim();
  const isEmailOnlyFallback = trimmedEmail && trimmedName.toLowerCase() === trimmedEmail.toLowerCase();
  if (trimmedName && !isEmailOnlyFallback) {
    return trimmedName;
  }
  const trimmedProvider = providerIdentity?.trim();
  if (trimmedProvider) {
    return trimmedProvider;
  }
  return trimmedEmail;
}

function initialsFrom(label: string, email: string): string {
  const raw = label.trim() || email.trim();
  const providerInner = /^(?:Google|Microsoft)\s*\((.+)\)$/i.exec(raw)?.[1]?.trim();
  const source = providerInner || raw;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'CW';
  }
  const alnum = source.replace(/[^a-zA-Z0-9]/g, '');
  return alnum.slice(0, 2).toUpperCase() || 'CW';
}

/** The person's own menu: profile, settings, theme, help and signing out. The same one in the header and on Home. */
export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  userAvatarUrl, userDisplayName, userProviderIdentity, userEmail, appearance, onChangeAppearance, onOpenProfile, onOpenSettings, onOpenHelp, onSignOut, compact = false
}) => {
  const label = resolveUserIdentityLabel(userDisplayName, userProviderIdentity, userEmail);
  return (
    <PopoverMenu
      ariaLabel={`Account menu for ${label}`}
      triggerClassName={compact ? 'cw-profile-circle' : 'cw-profile-trigger'}
      triggerTitle={label}
      menuWidth={272}
      inlineAfter={onChangeAppearance ? {
        id: onOpenSettings ? 'settings' : 'profile',
        content: (
          <div className="cw-profile-theme" role="group" aria-label="Theme">
            <span>Theme</span>
            {([
              ['light', 'Light', SunIcon], ['dark', 'Dark', MoonIcon], ['system', 'System', MonitorIcon]
            ] as const).map(([mode, title, Icon]) => (
              <button className="cw-profile-theme-button" key={mode} type="button" role="menuitemradio" aria-label={title}
                aria-checked={appearance === mode} title={title} onClick={() => onChangeAppearance(mode)}>
                <Icon />
              </button>
            ))}
          </div>
        )
      } : undefined}
      header={
        <div data-testid="account-menu-identity" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cw-text-primary)', overflowWrap: 'anywhere' }}>{label}</span>
          {userEmail && userEmail !== label ? (
            <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', wordBreak: 'break-word' }}>
              {userEmail}
            </span>
          ) : null}
        </div>
      }
      triggerLabel={(open) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <Avatar
            size={28}
            src={userAvatarUrl || undefined}
            style={{
              backgroundColor: userAvatarUrl ? 'var(--cw-bg-subtle)' : 'var(--cw-avatar-bg)',
              fontSize: '12px',
              fontWeight: 600,
              flexShrink: 0
            }}
          >
            {!userAvatarUrl ? initialsFrom(label, userEmail) : null}
          </Avatar>
          {compact ? null : <>
          <span
            className="cw-user-name-label"
            style={{
              fontSize: '13px',
              fontWeight: 500,
              maxWidth: '180px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {label}
          </span>
          {open ? <ChevronUp /> : <ChevronDown />}
          </>}
        </span>
      )}
      items={[
        { id: 'profile', label: 'My Profile', icon: <ProfileIcon />, onSelect: onOpenProfile },
        ...(onOpenSettings ? [{ id: 'settings', label: 'Settings', icon: <ProfileSettingsIcon />, onSelect: onOpenSettings }] : []),
        { id: 'help', label: 'Help & Guides', icon: <HelpIcon />, onSelect: onOpenHelp },
        { id: 'sign_out', label: 'Sign Out', icon: <SignOutIcon />, onSelect: onSignOut }
      ]}
    />
  );
};
