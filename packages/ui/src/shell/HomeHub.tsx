import React, { useEffect, useState } from 'react';
import type { OrganisationLifecycle, OrganisationRole, PanelDefinition } from '@cwos/domain';
import { usePanelLayout } from '../components/CustomPanels';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { ContextMenu, isEditableContextTarget, triggerUniversalRefresh } from '../components/Overlays';
import { BellIcon, DestinationIcon, EditIcon, RestoreRecordIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { AskSearchComposer } from './AskSearchComposer';
import type { ComposerDraft } from './composerServices';
import { CustomizeHomeDialog } from './CustomizeHome';
import { useShortcutHints, withShortcutHint } from '../components/workspaceShortcuts';
import { Badge, Button, Tooltip } from 'antd';
import { ProfileMenu, type ProfileMenuProps } from './ProfileMenu';

export type HomeDestination =
  | 'my_work' | 'library' | 'people' | 'contacts' | 'org_settings'
  | 'boards' | 'tasks' | 'schedule' | 'meetings' | 'storage' | 'notifications' | 'settings' | 'help';

export interface HomeHubProps {
  role: OrganisationRole;
  orgName?: string | null;
  orgLogoUrl?: string | null;
  showOrgNameOnHome?: boolean;
  orgLifecycle: OrganisationLifecycle;
  preferredDisplayName?: string | null;
  userDisplayName?: string | null;
  userEmail?: string | null;
  now?: Date;
  isOffline?: boolean;
  onNavigate: (destination: HomeDestination) => void;
  onReviewSubscription?: () => void;
  onSubmit: (query: string, draft: ComposerDraft) => void;
  /** Set while a conversation is minimized. After Close there is nothing to go back to, so it is left out. */
  onResume?: () => void;
  unreadNotifications?: number;
  notificationsOpen?: boolean;
  onOpenNotifications?: () => void;
  account?: Omit<ProfileMenuProps, 'compact'>;
}

function isEmailLikeOrInvalidGreetingName(candidate: string, userEmail?: string | null): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return true;
  const trimmedEmail = (userEmail ?? '').trim().toLowerCase();
  if (trimmedEmail && trimmed.toLowerCase() === trimmedEmail) return true;
  return trimmed.includes('@') && /\S+@\S+\.\S+/.test(trimmed);
}

/**
 * Resolves the user's personalised greeting name:
 * 1. Preferred display name where available.
 * 2. Profile display name as fallback.
 * Never returns an email address or infers a name from an email address.
 */
export function resolveGreetingDisplayName(options: {
  preferredDisplayName?: string | null;
  userDisplayName?: string | null;
  userEmail?: string | null;
}): string | null {
  const candidates = [options.preferredDisplayName, options.userDisplayName];
  for (const raw of candidates) {
    const trimmed = (raw ?? '').trim();
    if (trimmed && !isEmailLikeOrInvalidGreetingName(trimmed, options.userEmail)) {
      return raw === options.preferredDisplayName ? trimmed : firstName(trimmed);
    }
  }
  return null;
}

/** The first word that is a name: not an initial, as in "S. Priya" or "K.S. Ravi", and not a title. The whole name when there is none. */
function firstName(name: string): string {
  return name.split(/\s+/).find((word) => !/^(\p{L}\p{M}*\.?)$|\.$|^(\p{L}\p{M}*\.)+\p{L}?$|^(mr|mrs|ms|miss|dr|prof|ar|er|sri|smt|thiru)$/iu.test(word)) ?? name;
}

/**
 * Formats the current date in the user's effective local timezone (e.g. "Tuesday, 15 December").
 */
export function formatHomeCurrentDate(
  now: Date = new Date(),
  timeZone?: string
): string {
  const formatPart = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', timeZone ? { ...options, timeZone } : options).format(now);
  const weekday = formatPart({ weekday: 'long' });
  const day = formatPart({ day: 'numeric' });
  const month = formatPart({ month: 'long' });
  return `${weekday}, ${day} ${month}`;
}

/**
 * Deterministic device-local time-based greeting for resting Home.
 * - Morning:   05:00–11:59
 * - Afternoon: 12:00–16:59
 * - Evening:   17:00–04:59
 * Uses actual personal display name only (never email-only fallback or Organisation name).
 */
export function computeTimeOfDayGreeting(
  displayNameOrOptions?:
    | string
    | null
    | {
        preferredDisplayName?: string | null;
        userDisplayName?: string | null;
        userEmail?: string | null;
      },
  now: Date = new Date()
): string {
  const hour = now.getHours();
  const salutation =
    hour >= 5 && hour < 12
      ? 'Good morning'
      : hour >= 12 && hour < 17
        ? 'Good afternoon'
        : 'Good evening';

  const resolved =
    typeof displayNameOrOptions === 'object' && displayNameOrOptions !== null
      ? resolveGreetingDisplayName(displayNameOrOptions)
      : resolveGreetingDisplayName({ userDisplayName: displayNameOrOptions });

  return resolved ? `${salutation}, ${resolved.replace(/\.$/, '')}.` : `${salutation}.`;
}

interface HomeShortcut extends PanelDefinition { id: HomeDestination; adminOnly?: boolean }

/** Every place Home can lead to. Projects are in My Work, and Chat stays in the sidebar. */
const HOME_SHORTCUTS: HomeShortcut[] = [
  { id: 'my_work', label: 'My Work' },
  { id: 'library', label: 'Library' },
  { id: 'people', label: 'People' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'boards', label: 'Boards', defaultHidden: true },
  { id: 'org_settings', label: 'Organisation Settings', adminOnly: true },
  { id: 'tasks', label: 'Tasks', defaultHidden: true },
  { id: 'schedule', label: 'Schedule', defaultHidden: true },
  { id: 'meetings', label: 'Meetings', defaultHidden: true },
  { id: 'storage', label: 'Storages', adminOnly: true, defaultHidden: true },
  { id: 'settings', label: 'Profile & Settings', defaultHidden: true }
];

/** What this person may open. A place that needs a role is not even offered without it. */
export const homeShortcutsFor = (role: OrganisationRole): HomeShortcut[] =>
  HOME_SHORTCUTS
    .filter((shortcut) => !shortcut.adminOnly || role === 'owner' || role === 'admin')
    .map((shortcut) => (shortcut.id === 'boards' && role === 'owner' ? { ...shortcut, defaultHidden: false } : shortcut));

/**
 * Home (owner, 2026-12-25): the Organisation's name, a greeting, one field for questions and searches, and the shortcuts a
 * person chose. No header, sidebar, widgets, cards or lists. Two things tell of the rest: the person's photo with their menu, and
 * the number of unread notifications, on the way that leads to them.
 */
export const HomeHub: React.FC<HomeHubProps> = ({
  role, orgName, orgLogoUrl, showOrgNameOnHome = false, orgLifecycle, preferredDisplayName, userDisplayName, userEmail, now, isOffline, onNavigate, onReviewSubscription, onSubmit, onResume, unreadNotifications = 0, notificationsOpen = false, onOpenNotifications, account
}) => {
  useShortcutHints();
  const [clockTick, setClockTick] = useState<Date>(() => now ?? new Date());
  const [customizing, setCustomizing] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => setLogoFailed(false), [orgLogoUrl]);
  useEffect(() => {
    if (now) { setClockTick(now); return; }
    const timer = window.setInterval(() => setClockTick(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [now]);

  const shortcuts = homeShortcutsFor(role);
  const { layout, editable, save } = usePanelLayout('home', shortcuts);
  const [dragId, setDragId] = useState<HomeDestination | null>(null);
  const [dragOverId, setDragOverId] = useState<HomeDestination | null>(null);
  const [homeMenu, setHomeMenu] = useState<{ x: number; y: number } | null>(null);
  const shown = layout.order.filter((id) => !layout.hidden.includes(id)).map((id) => shortcuts.find((shortcut) => shortcut.id === id)!);

  const handleDropShortcut = (targetId: HomeDestination) => {
    if (!editable || !dragId || dragId === targetId) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const nextOrder = [...layout.order];
    const fromIdx = nextOrder.indexOf(dragId);
    const toIdx = nextOrder.indexOf(targetId);
    if (fromIdx >= 0 && toIdx >= 0) {
      const [moved] = nextOrder.splice(fromIdx, 1);
      if (moved) {
        nextOrder.splice(toIdx, 0, moved);
        save({ ...layout, order: nextOrder });
      }
    }
    setDragId(null);
    setDragOverId(null);
  };

  const badgeText = unreadNotifications > 99 ? '99+' : String(unreadNotifications);

  return (
    <main
      className="cw-home-stage"
      data-testid="home-workspace"
      onContextMenu={(event) => {
        if (event.defaultPrevented || isEditableContextTarget(event.target)) return;
        event.preventDefault();
        setHomeMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <ContextMenu
        open={Boolean(homeMenu)}
        x={homeMenu?.x ?? 0}
        y={homeMenu?.y ?? 0}
        ariaLabel="Home actions"
        onClose={() => setHomeMenu(null)}
        items={[
          ...(editable ? [{ id: 'home-ctx-customize', group: 'customize', label: 'Customize Home', onSelect: () => { setHomeMenu(null); setCustomizing(true); } }] : []),
          { id: 'home-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setHomeMenu(null); triggerUniversalRefresh(); } }
        ]}
      />
      <div className="cw-home-account">
        <Tooltip title={notificationsOpen ? null : withShortcutHint('Notifications', 'openNotifications')}>
          <Button
            type="text"
            className="cw-home-notify-btn"
            data-testid="home-notifications-button"
            aria-label={unreadNotifications > 0 ? `Notifications (${badgeText} unread)` : 'Notifications'}
            onClick={() => (onOpenNotifications ? onOpenNotifications() : onNavigate('notifications'))}
            icon={(
              <Badge count={unreadNotifications} overflowCount={99} size="small" data-testid="home-unread">
                <BellIcon size={18} />
              </Badge>
            )}
          />
        </Tooltip>
        {account ? <ProfileMenu {...account} compact /> : null}
      </div>
      <div className="cw-home-group">
        {orgLifecycle === 'restricted' ? (
          <div data-testid="restricted-home-banner" style={{ width: '100%', maxWidth: 640 }}>
            <SemanticBanner tone="advisory" announce title="This organisation is read-only. You can still view and search existing work."
              action={(role === 'admin' || role === 'owner') && onReviewSubscription ? <Button type="text" className="cw-link-button" onClick={onReviewSubscription}>Review subscription</Button> : undefined} />
          </div>
        ) : null}
        <div className="cw-home-head">
          {(orgLogoUrl && !logoFailed) || showOrgNameOnHome ? (
            <div className="cw-home-org-brand">
              {orgLogoUrl && !logoFailed ? (
                <img src={orgLogoUrl} alt={orgName?.trim() ? `${orgName.trim()} logo` : ''} data-testid="home-org-logo" className="cw-home-org-logo" onError={() => setLogoFailed(true)} />
              ) : null}
              {showOrgNameOnHome ? (
                <p className="cw-home-org" data-testid="global-org-name">{orgName?.trim() || 'Creative Work OS'}</p>
              ) : null}
            </div>
          ) : null}
          {isOffline ? <span data-testid="global-offline-indicator"><Tooltip title="You see what this device loaded last. Search needs a connection."><StatusPill tone="warning">Offline</StatusPill></Tooltip></span> : null}
          <h1 className="cw-home-greeting" data-testid="home-greeting">{computeTimeOfDayGreeting({ preferredDisplayName, userDisplayName, userEmail }, now ?? clockTick)}</h1>
        </div>
        <div className="cw-home-ask">
          <AskSearchComposer variant="home" draftKey="home" onSubmit={onSubmit} />
          {onResume ? <Button type="link" className="cw-home-resume" data-testid="home-resume-conversation-btn" icon={<RestoreRecordIcon size={14} />} onClick={onResume}>Resume conversation</Button> : null}
        </div>
        <nav aria-label="Workspace destinations" className="cw-home-dock" data-destination-count={shown.length}>
          {shown.map(({ id, label }) => (
            <Button
              type="text"
              key={id}
              className="cw-home-dest"
              data-testid={`home-dest-${id}`}
              data-about={id}
              data-drag-over={dragOverId === id ? 'true' : undefined}
              draggable={editable}
              onDragStart={(e) => {
                if (!editable) return;
                setDragId(id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', id);
              }}
              onDragOver={(e) => {
                if (!editable || !dragId || dragId === id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDragOverId(id);
              }}
              onDragLeave={() => {
                if (dragOverId === id) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropShortcut(id);
              }}
              onDragEnd={() => {
                setDragId(null);
                setDragOverId(null);
              }}
              onClick={() => onNavigate(id)}
            >
              <span className="cw-home-tile-icon" aria-hidden="true"><DestinationIcon kind={id} size={22} /></span>
              <span>{label}</span>
            </Button>
          ))}
        </nav>
      </div>
      {editable ? <Tooltip title="Customize Home"><Button type="text" className="cw-home-customize" aria-label="Customize Home" data-testid="customize-home" icon={<EditIcon size={16} />} onClick={() => setCustomizing(true)} /></Tooltip> : null}
      {customizing ? <CustomizeHomeDialog shortcuts={shortcuts} onClose={() => setCustomizing(false)} /> : null}
    </main>
  );
};
