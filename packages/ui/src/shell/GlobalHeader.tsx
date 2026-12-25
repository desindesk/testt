import { useShortcutHints, withShortcutHint } from '../components/workspaceShortcuts';
import type { AppearanceMode } from '../design-system/appearance';
import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { BellIcon, ChevronRight, DestinationIcon, HelpIcon, MenuIcon, MonitorIcon, MoonIcon, ProfileIcon, ProfileSettingsIcon, SignOutIcon, SunIcon } from '../components/Icons';
import { anchorPanelStart, anchorPanelEnd } from '../components/anchorPanel';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { StatusPill } from '../components/InputsAndPills';
import { Avatar, Badge, Button, Tooltip } from 'antd';

export type TopNavDestination =
  | 'home'
  | 'my_work'
  | 'projects'
  | 'chat'
  | 'library'
  | 'people'
  | 'contacts'
  | 'org_settings';

export interface GlobalHeaderProps {
  orgName?: string;
  orgLogoUrl?: string | null;
  showPersistentTopNav?: boolean;
  activeTopNav?: TopNavDestination;
  onNavigateTopNav?: (dest: TopNavDestination) => void;
  isOffline: boolean;
  unreadNotificationsCount: number;
  /** No longer shown here: Chat lives in the workspace sidebar. Kept so older callers still compile. */
  unreadChatCount?: number;
  notificationsOpen?: boolean;
  onOpenNotifications: () => void;
  userAvatarUrl?: string | null;
  userDisplayName: string;
  userProviderIdentity?: string | null;
  userEmail: string;
  userRole: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  onOpenProfile: () => void;
  onOpenSettings?: () => void;
  onOpenOrgSettings?: () => void;
  appearance?: AppearanceMode;
  onChangeAppearance?: (mode: AppearanceMode) => void;
  onOpenHelp: () => void;
  /** Help for the page that is open. */
  onOpenPageHelp?: () => void;
  onSignOut: () => void;
  sidebarOpen?: boolean;
  onToggleMobileSidebar?: () => void;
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

export interface AccountMenuProps {
  userAvatarUrl?: string | null;
  userDisplayName: string;
  userProviderIdentity?: string | null;
  userEmail: string;
  userSubtitle?: string;
  onOpenProfile: () => void;
  onOpenSettings?: () => void;
  onOpenOrgSettings?: () => void;
  appearance?: AppearanceMode;
  onChangeAppearance?: (mode: AppearanceMode) => void;
  onOpenHelp: () => void;
  onSignOut: () => void;
  align?: 'start' | 'end';
  inSidebar?: boolean;
}

export const AccountMenu: React.FC<AccountMenuProps> = ({
  userAvatarUrl,
  userDisplayName,
  userProviderIdentity,
  userEmail,
  userSubtitle,
  onOpenProfile,
  onOpenSettings,
  onOpenOrgSettings,
  appearance,
  onChangeAppearance,
  onOpenHelp,
  onSignOut,
  align = 'start',
  inSidebar = false
}) => {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const label = resolveUserIdentityLabel(userDisplayName, userProviderIdentity, userEmail);
  const subtitle = (userSubtitle ?? '').trim() || (userEmail && userEmail !== label ? userEmail : '');

  useTemporaryOverlay(open, {
    contains: (path) => containerRef.current !== null && path.includes(containerRef.current),
    dismiss: (reason) => {
      if (reason === 'escape') triggerRef.current?.focus();
      setOpen(false);
    }
  });

  const choose = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={containerRef} className="cw-account-menu-root">
      <button
        ref={triggerRef}
        type="button"
        className="cw-profile-trigger cw-account-trigger"
        aria-label={`Account menu for ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Avatar
          size={32}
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
        <span className={inSidebar ? 'cw-sidebar-account-meta cw-account-trigger-text' : 'cw-user-name-label cw-account-trigger-text'}>
          <span className="cw-account-trigger-name">{label}</span>
          {subtitle ? <span className="cw-account-trigger-sub">{subtitle}</span> : null}
        </span>
      </button>

      {open ? (
        <div
          ref={align === 'start' ? anchorPanelStart : anchorPanelEnd}
          role="menu"
          aria-label={`Account menu for ${label}`}
          className="cw-account-popover"
        >
          <button
            type="button"
            role="menuitem"
            className="cw-account-popover-header"
            data-testid="account-menu-identity"
            onClick={() => choose(onOpenProfile)}
          >
            <Avatar
              size={34}
              src={userAvatarUrl || undefined}
              style={{
                backgroundColor: userAvatarUrl ? 'var(--cw-bg-subtle)' : 'var(--cw-avatar-bg)',
                fontSize: '13px',
                fontWeight: 600,
                flexShrink: 0
              }}
            >
              {!userAvatarUrl ? initialsFrom(label, userEmail) : null}
            </Avatar>
            <span className="cw-account-trigger-text">
              <span className="cw-account-popover-name">{label}</span>
              {subtitle ? <span className="cw-account-trigger-sub">{subtitle}</span> : null}
            </span>
            <span className="cw-account-chevron" aria-hidden="true"><ChevronRight size={13} /></span>
          </button>

          <div className="cw-account-divider" role="separator" />

          <div className="cw-account-group">
            <button type="button" role="menuitem" className="cw-account-item" onClick={() => choose(onOpenProfile)}>
              <span className="cw-account-item-icon" aria-hidden="true"><ProfileIcon size={17} /></span>
              <span className="cw-account-item-label">Profile</span>
            </button>
            {onOpenSettings ? (
              <button type="button" role="menuitem" className="cw-account-item" onClick={() => choose(onOpenSettings)}>
                <span className="cw-account-item-icon" aria-hidden="true"><ProfileSettingsIcon size={17} /></span>
                <span className="cw-account-item-label">Settings</span>
              </button>
            ) : null}
            {onOpenOrgSettings ? (
              <button type="button" role="menuitem" className="cw-account-item" data-testid="account-org-settings" onClick={() => choose(onOpenOrgSettings)}>
                <span className="cw-account-item-icon" aria-hidden="true"><DestinationIcon kind="org_settings" size={17} /></span>
                <span className="cw-account-item-label">Organisation Settings</span>
              </button>
            ) : null}
            {onChangeAppearance ? (
              <div className="cw-account-theme-row" role="group" aria-label="Theme">
                <span className="cw-account-item-icon" aria-hidden="true"><SunIcon size={17} /></span>
                <span className="cw-account-item-label">Theme</span>
                <div className="cw-account-theme-pills">
                  {([
                    ['light', 'Light', SunIcon], ['dark', 'Dark', MoonIcon], ['system', 'System', MonitorIcon]
                  ] as const).map(([mode, title, Icon]) => (
                    <button
                      className="cw-profile-theme-button"
                      key={mode}
                      type="button"
                      role="menuitemradio"
                      aria-label={title}
                      aria-checked={appearance === mode}
                      title={title}
                      onClick={() => onChangeAppearance(mode)}
                    >
                      <Icon size={14} />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="cw-account-divider" role="separator" />

          <div className="cw-account-group">
            <button type="button" role="menuitem" className="cw-account-item" onClick={() => choose(onOpenHelp)}>
              <span className="cw-account-item-icon" aria-hidden="true"><HelpIcon size={17} /></span>
              <span className="cw-account-item-label">Help</span>
              <span className="cw-account-chevron" aria-hidden="true"><ChevronRight size={13} /></span>
            </button>
            <button type="button" role="menuitem" className="cw-account-item" onClick={() => choose(onSignOut)}>
              <span className="cw-account-item-icon" aria-hidden="true"><SignOutIcon size={17} /></span>
              <span className="cw-account-item-label">Log out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

/** Primary navigation items now live in the sidebar (MyWorkSidebar). */

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  orgName,
  orgLogoUrl,
  showPersistentTopNav = true,
  onNavigateTopNav,
  isOffline,
  unreadNotificationsCount,
  notificationsOpen = false,
  onOpenNotifications,
  onOpenPageHelp,
  sidebarOpen = false,
  onToggleMobileSidebar
}) => {
  useShortcutHints();
  // A logo that cannot load is left out rather than shown broken.
  const [logoFailed, setLogoFailed] = React.useState(false);
  React.useEffect(() => setLogoFailed(false), [orgLogoUrl]);
  const badgeText = unreadNotificationsCount > 99 ? '99+' : String(unreadNotificationsCount);
  return (
    <header className="cw-shell-header" data-sidebar-open={showPersistentTopNav && sidebarOpen ? 'true' : 'false'}>
      <div className="cw-header-left">
        {showPersistentTopNav && onToggleMobileSidebar ? (
          <Button className="cw-mobile-sidebar-toggle" aria-label="Toggle workspace navigation" onClick={onToggleMobileSidebar} style={{ flexShrink: 0 }}>
            <MenuIcon size={18} />
          </Button>
        ) : null}

        {/* Organisation identity: its logo (when one is set) beside its name. Inside the workspace it also returns Home. */}
        {(() => {
          const name = (orgName ?? '').trim() || 'Creative Work OS';
          const content = (
            <>
              {orgLogoUrl && !logoFailed ? (
                <img src={orgLogoUrl} alt="" data-testid="global-org-logo" className="cw-org-logo" onError={() => setLogoFailed(true)} />
              ) : null}
              <span data-testid="global-org-name" className="cw-org-name" title={name}>{name}</span>
            </>
          );
          return showPersistentTopNav && onNavigateTopNav ? (
            <Button type="text" data-testid="global-org-identity" className="cw-org-identity cw-org-identity--link" aria-label={`${name}, Home`} title={withShortcutHint('Home', 'goHome')} onClick={() => onNavigateTopNav('home')}>
              {content}
            </Button>
          ) : (
            <div data-testid="global-org-identity" className="cw-org-identity">{content}</div>
          );
        })()}

        {/* Primary navigation now lives in the left sidebar. */}
      </div>

      {/* Right shell: conditional Offline -> Notifications -> User Identity */}
      <div className="cw-header-right">
        {isOffline ? (
          <div data-testid="global-offline-indicator">
            <Tooltip title="You see what this device loaded last. Changes to Tasks, Notes and file details are sent when you are connected again."><StatusPill tone="warning">Offline</StatusPill></Tooltip>
          </div>
        ) : null}

        {onOpenPageHelp ? (
          <Tooltip title="Help for this page">
            <Button type="text" data-testid="page-help" aria-label="Help for this page" onClick={onOpenPageHelp} style={{ width: 34 }}><HelpIcon size={17} /></Button>
          </Tooltip>
        ) : null}
        <Tooltip title={notificationsOpen ? null : withShortcutHint('Notifications', 'openNotifications')}>
          <Button type="text" data-testid="global-notifications-button" aria-haspopup="dialog" aria-expanded={notificationsOpen} aria-label={
              unreadNotificationsCount > 0
                ? `Notifications (${badgeText} unread)`
                : 'Notifications'
            } onClick={onOpenNotifications} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '34px' }}>
            <Badge count={unreadNotificationsCount} overflowCount={99} size="small" data-testid={unreadNotificationsCount > 0 ? 'global-notifications-badge' : undefined}>
              <BellIcon size={18} />
            </Badge>
          </Button>
        </Tooltip>

        {/* Account menu now lives at the bottom of the left sidebar. */}
      </div>
    </header>
  );
};
