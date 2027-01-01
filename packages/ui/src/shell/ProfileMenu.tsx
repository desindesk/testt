import React from 'react';
import { Avatar } from 'antd';
import type { OrganisationRole } from '@cwos/domain';
import { ChevronRight, HelpIcon, MonitorIcon, MoonIcon, OrganisationIcon, ProfileIcon, ProfileSettingsIcon, SignOutIcon, SunIcon } from '../components/Icons';
import { ConfirmDialog, PopoverMenu } from '../components/Overlays';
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
  /** Only for people who may open them. */
  onOpenOrganisationSettings?: () => void;
  userRole?: OrganisationRole;
  onOpenHelp: () => void;
  onSignOut: () => void;
  /** Home shows the photo alone. */
  compact?: boolean;
  /** The sidebar shows only its icons. */
  collapsed?: boolean;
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

/** The person's own menu. At the foot of the sidebar with their name and role, and on Home as the photo alone. */
export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  userAvatarUrl, userDisplayName, userProviderIdentity, userEmail, userRole, appearance, onChangeAppearance, onOpenProfile, onOpenSettings, onOpenOrganisationSettings, onOpenHelp, onSignOut, compact = false, collapsed = false
}) => {
  const label = resolveUserIdentityLabel(userDisplayName, userProviderIdentity, userEmail);
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);
  const photo = (size: number) => (
    <Avatar size={size} src={userAvatarUrl || undefined} style={{ backgroundColor: userAvatarUrl ? 'var(--cw-bg-subtle)' : 'var(--cw-avatar-bg)', fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
      {!userAvatarUrl ? initialsFrom(label, userEmail) : null}
    </Avatar>
  );
  const role = userRole ? { owner: 'Owner', admin: 'Admin', member: 'Member' }[userRole] : null;
  const alone = compact || collapsed;
  return (
    <>
    <PopoverMenu
      ariaLabel={`Account menu for ${label}`}
      triggerClassName={alone ? 'cw-profile-circle' : 'cw-profile-trigger'}
      triggerTestId="account-trigger"
      triggerTitle={label}
      panelClassName="cw-profile-panel"
      align={compact ? 'end' : 'start'}
      menuWidth={272}
      inlineAfter={onChangeAppearance ? {
        id: onOpenOrganisationSettings ? 'org_settings' : 'profile',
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
      header={(close) => (
        <button type="button" className="cw-profile-card" data-testid="account-menu-identity" aria-label={`Open the profile of ${label}`} onClick={() => { close(); onOpenProfile(); }}>
          {photo(36)}
          <span><strong>{label}</strong>{userEmail && userEmail !== label ? <small>{userEmail}</small> : null}</span>
          <ChevronRight size={12} />
        </button>
      )}
      triggerLabel={() => (alone ? photo(compact ? 28 : 32) : (
        <span className="cw-profile-who">
          {photo(32)}
          <span><span className="cw-user-name-label">{label}</span>{role ? <small>{role}</small> : null}</span>
        </span>
      ))}
      items={[
        { id: 'profile', group: 'me', label: 'Profile & Settings', icon: <ProfileSettingsIcon />, onSelect: onOpenProfile },
        ...(onOpenOrganisationSettings ? [{ id: 'org_settings', group: 'me', label: 'Organisation Settings', icon: <OrganisationIcon />, onSelect: onOpenOrganisationSettings }] : []),
        { id: 'help', group: 'end', label: 'Help', icon: <HelpIcon />, onSelect: onOpenHelp },
        { id: 'sign_out', group: 'end', label: 'Log out', icon: <SignOutIcon />, onSelect: () => setConfirmSignOut(true) }
      ]}
    />
    <ConfirmDialog
      open={confirmSignOut}
      title="Log out?"
      consequence="You will be signed out of Creative Work OS on this device."
      confirmLabel="Log out"
      destructive
      onCancel={() => setConfirmSignOut(false)}
      onConfirm={() => { setConfirmSignOut(false); onSignOut(); }}
    />
    </>
  );
};
