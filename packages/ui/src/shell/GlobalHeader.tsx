import { useShortcutHints, withShortcutHint, type WorkspaceShortcut } from '../components/workspaceShortcuts';
import type { AppearanceMode } from '../design-system/appearance';
import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { BellIcon, ChevronDown, ChevronUp, HelpIcon, MenuIcon, MonitorIcon, MoonIcon, ProfileIcon, ProfileSettingsIcon, SignOutIcon, SunIcon } from '../components/Icons';
import { PopoverMenu } from '../components/Overlays';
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

const TOP_NAV_COMMANDS: Partial<Record<TopNavDestination, WorkspaceShortcut>> = {
  home: 'goHome', my_work: 'goMyWork', projects: 'goProjects', library: 'goLibrary', people: 'goPeople', contacts: 'goContacts', org_settings: 'goSettings'
};

/** Under More, where the button carries the name of the open page (UX-113). */
const MORE_ITEMS: Array<{ id: TopNavDestination; label: string; adminOnly?: boolean }> = [
  { id: 'people', label: 'People' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'org_settings', label: 'Organisation Settings', adminOnly: true }
];

const TOP_NAV_ITEMS: Array<{ id: TopNavDestination; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'my_work', label: 'Workspace' },
  { id: 'projects', label: 'Projects' },
  { id: 'library', label: 'Library' }
];

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  orgName,
  orgLogoUrl,
  showPersistentTopNav = true,
  activeTopNav,
  onNavigateTopNav,
  isOffline,
  unreadNotificationsCount,
  notificationsOpen = false,
  onOpenNotifications,
  userAvatarUrl,
  userDisplayName,
  userProviderIdentity,
  userEmail,
  userRole,
  onOpenProfile, onOpenSettings, appearance, onChangeAppearance,
  onOpenHelp,
  onOpenPageHelp,
  onSignOut,
  sidebarOpen = false,
  onToggleMobileSidebar
}) => {
  useShortcutHints();
  // A logo that cannot load is left out rather than shown broken.
  const [logoFailed, setLogoFailed] = React.useState(false);
  React.useEffect(() => setLogoFailed(false), [orgLogoUrl]);
  const badgeText = unreadNotificationsCount > 99 ? '99+' : String(unreadNotificationsCount);
  const label = resolveUserIdentityLabel(userDisplayName, userProviderIdentity, userEmail);
  const canSeeOrgSettings = userRole === 'admin' || userRole === 'owner';
  const moreItems = MORE_ITEMS.filter((item) => !item.adminOnly || canSeeOrgSettings);
  const openUnderMore = moreItems.find((item) => item.id === activeTopNav);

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

        {/* Persistent global navigation: text-only, role-based visibility, Indigo pill selection */}
        {showPersistentTopNav ? (
          <nav aria-label="Primary" className="cw-header-nav">
            {TOP_NAV_ITEMS.map((item) => {
              const isActive = activeTopNav === item.id;
              return (
                <Button type="text" key={item.id} className="cw-header-nav-btn" data-testid={`global-nav-${item.id}`} title={TOP_NAV_COMMANDS[item.id] ? withShortcutHint(item.label, TOP_NAV_COMMANDS[item.id]!) : undefined} aria-current={isActive ? 'page' : undefined} onClick={() => onNavigateTopNav?.(item.id)}>
                  {item.label}
                </Button>
              );
            })}
            <PopoverMenu
              triggerLabel={openUnderMore ? `More: ${openUnderMore.label}` : 'More'}
              triggerClassName="cw-header-nav-btn"
              triggerTestId="global-nav-more"
              triggerCurrent={Boolean(openUnderMore)}
              align="start"
              ariaLabel={openUnderMore ? `More, ${openUnderMore.label} is open` : 'More'}
              items={moreItems.map((item) => ({ id: item.id, label: item.label, current: item.id === activeTopNav, testId: `global-nav-${item.id}`, onSelect: () => onNavigateTopNav?.(item.id) }))}
            />
          </nav>
        ) : null}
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

        <PopoverMenu
          ariaLabel={`Account menu for ${label}`}
          triggerClassName="cw-profile-trigger"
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
            </span>
          )}
          items={[
            { id: 'profile', label: 'My Profile', icon: <ProfileIcon />, onSelect: onOpenProfile },
            ...(onOpenSettings ? [{ id: 'settings', label: 'Settings', icon: <ProfileSettingsIcon />, onSelect: onOpenSettings }] : []),
            { id: 'help', label: 'Help & Guides', icon: <HelpIcon />, onSelect: onOpenHelp },
            { id: 'sign_out', label: 'Sign Out', icon: <SignOutIcon />, onSelect: onSignOut }
          ]}
        />
      </div>
    </header>
  );
};
