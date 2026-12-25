import { useShortcutHints, withShortcutHint, type WorkspaceShortcut } from '../components/workspaceShortcuts';
import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { BellIcon, HelpIcon, MenuIcon } from '../components/Icons';
import { ProfileMenu, type ProfileMenuProps } from './ProfileMenu';
import { StatusPill } from '../components/InputsAndPills';
import { Badge, Button, Tooltip } from 'antd';

export type TopNavDestination =
  | 'home'
  | 'my_work'
  | 'projects'
  | 'chat'
  | 'library'
  | 'people'
  | 'contacts'
  | 'org_settings';

export interface GlobalHeaderProps extends Omit<ProfileMenuProps, 'compact'> {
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
  userRole: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  /** Help for the page that is open. */
  onOpenPageHelp?: () => void;
  sidebarOpen?: boolean;
  onToggleMobileSidebar?: () => void;
}

const TOP_NAV_COMMANDS: Partial<Record<TopNavDestination, WorkspaceShortcut>> = {
  home: 'goHome', my_work: 'goMyWork', projects: 'goProjects', library: 'goLibrary'
};

/** The four places of the header (owner, 2026-12-25). People, Contacts and Organisation Settings are reached from Home. */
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

        <ProfileMenu {...{ userAvatarUrl, userDisplayName, userProviderIdentity, userEmail, appearance, onChangeAppearance, onOpenProfile, onOpenSettings, onOpenHelp, onSignOut }} />
      </div>
    </header>
  );
};
