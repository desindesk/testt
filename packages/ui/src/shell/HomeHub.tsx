import React, { useEffect, useState } from 'react';
import type { OrganisationLifecycle, OrganisationRole, PanelDefinition } from '@cwos/domain';
import { usePanelLayout } from '../components/CustomPanels';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { DestinationIcon, EditIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { AskSearchComposer } from './AskSearchComposer';
import type { ComposerDraft } from './composerServices';
import { CustomizeHomeDialog } from './CustomizeHome';
import { useShortcutHints, withShortcutHint, type WorkspaceShortcut } from '../components/workspaceShortcuts';
import { Badge, Button, Tooltip } from 'antd';
import { ProfileMenu, type ProfileMenuProps } from './ProfileMenu';

export type HomeDestination =
  | 'my_work' | 'projects' | 'library' | 'people' | 'contacts' | 'org_settings'
  | 'boards' | 'tasks' | 'schedule' | 'meetings' | 'storage' | 'notifications' | 'settings' | 'help';

export interface HomeHubProps {
  role: OrganisationRole;
  orgName?: string | null;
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

const DESTINATION_COMMANDS: Partial<Record<HomeDestination, WorkspaceShortcut>> = {
  my_work: 'goMyWork', projects: 'goProjects', library: 'goLibrary', people: 'goPeople', contacts: 'goContacts', org_settings: 'goSettings',
  boards: 'goBoards', tasks: 'goTasks', schedule: 'goSchedule', meetings: 'goMeetings', notifications: 'openNotifications'
};

interface HomeShortcut extends PanelDefinition { id: HomeDestination; about: string; adminOnly?: boolean }

/** Every place Home can lead to. The first six stand there until a person chooses otherwise. Chat stays in the sidebar. */
const HOME_SHORTCUTS: HomeShortcut[] = [
  { id: 'my_work', label: 'Workspace', about: 'Your own files, Tasks and Schedule' },
  { id: 'projects', label: 'Projects', about: 'The work of your studio, with its files and people' },
  { id: 'library', label: 'Library', about: 'Files the whole studio uses again' },
  { id: 'people', label: 'People', about: 'Who works here, and in which Team' },
  { id: 'contacts', label: 'Contacts', about: 'Clients, consultants and suppliers' },
  { id: 'org_settings', label: 'Organisation Settings', about: 'Studio details, storage and subscription', adminOnly: true },
  { id: 'tasks', label: 'Tasks', about: 'What you have to do', defaultHidden: true },
  { id: 'schedule', label: 'Schedule', about: 'Your Events, Meetings and Reminders', defaultHidden: true },
  { id: 'meetings', label: 'Meetings', about: 'Agendas, minutes and what was decided', defaultHidden: true },
  { id: 'boards', label: 'Boards', about: 'Ideas and things to sort, on a canvas', defaultHidden: true },
  { id: 'storage', label: 'Storage & Connection', about: 'Where the files of the studio are', adminOnly: true, defaultHidden: true },
  { id: 'notifications', label: 'Notifications', about: 'What changed for you', defaultHidden: true },
  { id: 'settings', label: 'Settings', about: 'Your own preferences', defaultHidden: true },
  { id: 'help', label: 'Help & Guides', about: 'How things are done here', defaultHidden: true }
];

/** What this person may open. A place that needs a role is not even offered without it. */
export const homeShortcutsFor = (role: OrganisationRole): HomeShortcut[] => HOME_SHORTCUTS.filter((shortcut) => !shortcut.adminOnly || role === 'owner' || role === 'admin');

/**
 * Home (owner, 2026-12-25): the Organisation's name, a greeting, one field for questions and searches, and the shortcuts a
 * person chose. No header, sidebar, widgets, cards or lists. Two things tell of the rest: the person's photo with their menu, and
 * the number of unread notifications, on the way that leads to them.
 */
export const HomeHub: React.FC<HomeHubProps> = ({
  role, orgName, orgLifecycle, preferredDisplayName, userDisplayName, userEmail, now, isOffline, onNavigate, onReviewSubscription, onSubmit, onResume, unreadNotifications = 0, account
}) => {
  useShortcutHints();
  const [clockTick, setClockTick] = useState<Date>(() => now ?? new Date());
  const [customizing, setCustomizing] = useState(false);
  useEffect(() => {
    if (now) { setClockTick(now); return; }
    const timer = window.setInterval(() => setClockTick(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [now]);

  const shortcuts = homeShortcutsFor(role);
  const { layout, editable } = usePanelLayout('home', shortcuts);
  const shown = layout.order.filter((id) => !layout.hidden.includes(id)).map((id) => shortcuts.find((shortcut) => shortcut.id === id)!);

  // A person who put Notifications on Home sees the number there. For everybody else the bell is behind Workspace.
  const counted = shown.some(({ id }) => id === 'notifications') ? 'notifications' : 'my_work';

  return (
    <main className="cw-home-stage" data-testid="home-workspace">
      {account ? <div className="cw-home-account"><ProfileMenu {...account} compact /></div> : null}
      <div className="cw-home-group">
        {orgLifecycle === 'restricted' ? (
          <div data-testid="restricted-home-banner" style={{ width: '100%', maxWidth: 640 }}>
            <SemanticBanner tone="advisory" announce title="This organisation is read-only. You can still view and search existing work."
              action={(role === 'admin' || role === 'owner') && onReviewSubscription ? <Button type="text" className="cw-link-button" onClick={onReviewSubscription}>Review subscription</Button> : undefined} />
          </div>
        ) : null}
        <div className="cw-home-head">
          <p className="cw-home-org" data-testid="global-org-name">{orgName?.trim() || 'Creative Work OS'}</p>
          {isOffline ? <span data-testid="global-offline-indicator"><Tooltip title="You see what this device loaded last. Search needs a connection."><StatusPill tone="warning">Offline</StatusPill></Tooltip></span> : null}
          <h1 className="cw-home-greeting" data-testid="home-greeting">{computeTimeOfDayGreeting({ preferredDisplayName, userDisplayName, userEmail }, now ?? clockTick)}</h1>
        </div>
        <div className="cw-home-ask">
          <AskSearchComposer variant="home" draftKey="home" onSubmit={onSubmit} />
          {onResume ? <Button type="link" className="cw-home-resume" data-testid="home-resume-conversation-btn" onClick={onResume}>Resume conversation</Button> : null}
        </div>
        <nav aria-label="Workspace destinations" className="cw-home-dock" data-destination-count={shown.length}>
          {shown.map(({ id, label, about }) => (
            <Button type="text" key={id} className="cw-home-dest" aria-label={id === counted && unreadNotifications > 0 ? `${label}, ${unreadNotifications} unread ${unreadNotifications === 1 ? 'notification' : 'notifications'}` : undefined} data-testid={`home-dest-${id}`} title={`${about}\n${DESTINATION_COMMANDS[id] ? withShortcutHint(label, DESTINATION_COMMANDS[id]!) : label}`} onClick={() => onNavigate(id)}>
              <Badge count={id === counted ? unreadNotifications : 0} overflowCount={99} size="small" data-testid="home-unread" title=""><span className="cw-home-tile-icon" aria-hidden="true"><DestinationIcon kind={id} size={22} /></span></Badge>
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
