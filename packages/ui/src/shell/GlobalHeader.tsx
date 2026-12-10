import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { BellIcon } from '../components/Icons';
import { PopoverMenu } from '../components/Overlays';
import { StatusPill } from '../components/InputsAndPills';

export type TopNavDestination = 'home' | 'my_work' | 'projects' | 'library';

export interface GlobalHeaderProps {
  orgName: string;
  orgLogoUrl?: string | null;
  showPersistentTopNav: boolean;
  activeTopNav?: TopNavDestination;
  onNavigateTopNav?: (dest: TopNavDestination) => void;
  isOffline: boolean;
  unreadNotificationsCount: number;
  notificationsOpen?: boolean;
  onOpenNotifications: () => void;
  userAvatarUrl?: string | null;
  userDisplayName: string;
  userProviderIdentity?: string | null;
  userEmail: string;
  userRole: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  onOpenProfile: () => void;
  onOpenHelp: () => void;
  onSignOut: () => void;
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

function formatRoleLabel(role: OrganisationRole): string {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  return 'Member';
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

const TOP_NAV_ITEMS: Array<{ id: TopNavDestination; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'my_work', label: 'My Work' },
  { id: 'projects', label: 'Projects' },
  { id: 'library', label: 'Library' }
];

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  orgName,
  orgLogoUrl,
  showPersistentTopNav,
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
  onOpenProfile,
  onOpenHelp,
  onSignOut,
  onToggleMobileSidebar
}) => {
  const badgeText = unreadNotificationsCount > 99 ? '99+' : String(unreadNotificationsCount);
  const label = resolveUserIdentityLabel(userDisplayName, userProviderIdentity, userEmail);
  const roleLabel = formatRoleLabel(userRole);

  return (
    <header className="cw-shell-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
        {showPersistentTopNav && onToggleMobileSidebar ? (
          <button
            type="button"
            className="cw-mobile-sidebar-toggle"
            aria-label="Toggle workspace navigation"
            onClick={onToggleMobileSidebar}
            style={{
              border: '1px solid var(--cw-border-strong)',
              borderRadius: 'var(--cw-radius-sm)',
              background: 'var(--cw-bg-surface)',
              color: 'var(--cw-text-primary)',
              padding: '4px 8px',
              cursor: 'pointer'
            }}
          >
            Menu
          </button>
        ) : null}

        {/* Organisation identity: non-interactive in MVP, never replaced by CWOS branding, no logo placeholder */}
        <div
          data-testid="global-org-identity"
          style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}
        >
          {orgLogoUrl ? (
            <img
              src={orgLogoUrl}
              alt=""
              width={24}
              height={24}
              style={{ borderRadius: '4px', objectFit: 'cover' }}
            />
          ) : null}
          <span
            style={{
              fontWeight: 600,
              fontSize: '15px',
              color: 'var(--cw-text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {orgName}
          </span>
        </div>

        {/* Non-Home persistent navigation: text-only without destination icons (UX §18.1) */}
        {showPersistentTopNav ? (
          <nav aria-label="Primary" style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '16px' }}>
            {TOP_NAV_ITEMS.map((item) => {
              const isActive = activeTopNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onNavigateTopNav?.(item.id)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    borderBottom: `2px solid ${isActive ? 'var(--cw-accent-primary)' : 'transparent'}`,
                    padding: '6px 10px',
                    color: isActive ? 'var(--cw-accent-text)' : 'var(--cw-text-secondary)',
                    font: 'inherit',
                    fontWeight: isActive ? 600 : 500,
                    cursor: 'pointer'
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        ) : null}
      </div>

      {/* Right shell: conditional Offline -> Notifications -> User Identity */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
        {isOffline ? (
          <div data-testid="global-offline-indicator">
            <StatusPill tone="warning">Offline</StatusPill>
          </div>
        ) : null}

        <button
          type="button"
          data-testid="global-notifications-button"
          aria-haspopup="dialog"
          aria-expanded={notificationsOpen}
          aria-label={
            unreadNotificationsCount > 0
              ? `Notifications (${badgeText} unread)`
              : 'Notifications'
          }
          onClick={onOpenNotifications}
          style={{
            position: 'relative',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 8px',
            border: '1px solid transparent',
            borderRadius: 'var(--cw-radius-md)',
            background: 'transparent',
            color: 'var(--cw-text-primary)',
            cursor: 'pointer'
          }}
        >
          <BellIcon size={18} />
          {unreadNotificationsCount > 0 ? (
            <span
              data-testid="global-notifications-badge"
              style={{
                minWidth: '18px',
                height: '18px',
                padding: '0 5px',
                borderRadius: 'var(--cw-radius-pill)',
                background: 'var(--cw-accent-primary)',
                color: 'var(--cw-text-on-accent)',
                fontSize: '11px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {badgeText}
            </span>
          ) : null}
        </button>

        <PopoverMenu
          ariaLabel={`Account menu for ${label}`}
          header={
            <div data-testid="account-menu-identity" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>{label}</span>
              {userEmail && userEmail !== label ? (
                <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', wordBreak: 'break-word' }}>
                  {userEmail}
                </span>
              ) : null}
              <span style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>
                Role: {roleLabel}
              </span>
            </div>
          }
          triggerLabel={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <span
                aria-hidden="true"
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: 'var(--cw-radius-pill)',
                  background: 'var(--cw-bg-subtle)',
                  border: '1px solid var(--cw-border-strong)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--cw-text-primary)'
                }}
              >
                {userAvatarUrl ? <img src={userAvatarUrl} alt="" width={28} height={28} style={{ borderRadius: '50%', objectFit: 'cover' }} /> : initialsFrom(label, userEmail)}
              </span>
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
            </span>
          }
          items={[
            { id: 'profile', label: 'Profile', onSelect: onOpenProfile },
            { id: 'help', label: 'Help & Guides', onSelect: onOpenHelp },
            { id: 'sign_out', label: 'Sign out', onSelect: onSignOut }
          ]}
        />
      </div>
    </header>
  );
};
