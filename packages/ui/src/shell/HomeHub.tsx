import React, { useEffect, useState } from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { DestinationIcon } from '../components/Icons';
import { AskSearchComposer } from './AskSearchComposer';
import { useShortcutHints, withShortcutHint, type WorkspaceShortcut } from '../components/workspaceShortcuts';
import { Button } from 'antd';

export type HomeDestination =
  | 'my_work'
  | 'projects'
  | 'library'
  | 'chat'
  | 'people'
  | 'contacts'
  | 'settings'
  | 'org_settings';

export interface HomeHubProps {
  role: OrganisationRole;
  orgName?: string | null;
  orgLogoUrl?: string | null;
  orgLifecycle: OrganisationLifecycle;
  preferredDisplayName?: string | null;
  userDisplayName?: string | null;
  userEmail?: string | null;
  now?: Date;
  timeZone?: string;
  aiAvailable?: boolean;
  isSubmittingQuery?: boolean;
  /** Opens a module from the Home destination row. */
  onNavigate: (destination: HomeDestination) => void;
  onReviewSubscription?: () => void;
  onSubmitAskSearch: (query: string) => void | Promise<void>;
  recentThreadTitle?: string | null;
  onResumeRecent?: () => void;
  /** One quiet line or offer under the search field. */
  belowSearch?: React.ReactNode;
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
  my_work: 'goMyWork', projects: 'goProjects', library: 'goLibrary', chat: 'goChat', people: 'goPeople', contacts: 'goContacts', org_settings: 'goSettings'
};

/** What each place is for, shown when it is pointed at. */
const ABOUT: Partial<Record<HomeDestination, string>> = {
  my_work: 'Your own files, Tasks and Schedule', projects: 'The work of your studio, with its files and people', library: 'Files the whole studio uses again',
  people: 'Who works here, and in which Team', contacts: 'Clients, consultants and suppliers', org_settings: 'Studio details, storage and subscription'
};

const CORE_HOME_DESTINATIONS: Array<{ id: HomeDestination; label: string }> = [
  { id: 'my_work', label: 'Workspace' },
  { id: 'projects', label: 'Projects' },
  { id: 'library', label: 'Library' },
  { id: 'people', label: 'People' },
  { id: 'contacts', label: 'Contacts' }
];

/** Adaptive Home shortcuts: Owner/Admin get Organisation Settings; Members get personal Settings. */
export function homeDestinationsFor(role: OrganisationRole): Array<{ id: HomeDestination; label: string }> {
  if (role === 'owner' || role === 'admin') {
    return [...CORE_HOME_DESTINATIONS, { id: 'org_settings', label: 'Organisation Settings' }];
  }
  // A Member's own settings are in the account menu (UX §4).
  return [...CORE_HOME_DESTINATIONS];
}

/**
 * Standalone Home landing page (authoritative layout, restored 2026-12-17):
 * centred greeting, AI & Search composer, then one row of module destinations.
 * No sidebar, no workspace tabs, no widgets, cards, statistics or feeds.
 */
export const HomeHub: React.FC<HomeHubProps> = ({
  role,
  orgLifecycle,
  preferredDisplayName,
  userDisplayName,
  userEmail,
  now,
  aiAvailable = true,
  isSubmittingQuery = false,
  onNavigate,
  onReviewSubscription,
  onSubmitAskSearch,
  recentThreadTitle,
  onResumeRecent,
  belowSearch
}) => {
  useShortcutHints();
  const [clockTick, setClockTick] = useState<Date>(() => now ?? new Date());

  useEffect(() => {
    if (now) {
      setClockTick(now);
      return;
    }
    const timer = window.setInterval(() => setClockTick(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [now]);

  const canSeeOrgSettings = role === 'admin' || role === 'owner';
  const destinations = homeDestinationsFor(role);
  const greeting = computeTimeOfDayGreeting({ preferredDisplayName, userDisplayName, userEmail }, now ?? clockTick);

  return (
    <main className="cw-home-stage" data-testid="home-workspace">
      <div className="cw-home-group">
        {orgLifecycle === 'restricted' ? (
          <div data-testid="restricted-home-banner" style={{ width: '100%', maxWidth: '840px' }}>
            <SemanticBanner
              tone="advisory"
              announce
              title="This organisation is read-only. You can still view and search existing work."
              action={
                canSeeOrgSettings && onReviewSubscription ? (
                  <Button type="text" className="cw-link-button" onClick={onReviewSubscription}>
                    Review subscription
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : null}

        <h1 className="cw-home-greeting" data-testid="home-greeting">
          {greeting}
        </h1>

        <AskSearchComposer
          variant="home"
          aiAvailable={aiAvailable && orgLifecycle !== 'restricted'}
          isSubmitting={isSubmittingQuery}
          recentThreadTitle={recentThreadTitle}
          onResumeRecent={onResumeRecent}
          onSubmitQuery={onSubmitAskSearch}
        />

        {belowSearch}

        <nav aria-label="Workspace destinations" className="cw-home-dock" data-destination-count={destinations.length}>
          {destinations.map((dest) => (
            <Button type="text" key={dest.id} className="cw-home-dest" data-testid={`home-dest-${dest.id}`} title={[ABOUT[dest.id], DESTINATION_COMMANDS[dest.id] ? withShortcutHint(dest.label, DESTINATION_COMMANDS[dest.id]!) : dest.label].filter(Boolean).join('\n')} onClick={() => onNavigate(dest.id)}>
              <span className="cw-home-tile-icon" aria-hidden="true">
                <DestinationIcon kind={dest.id} size={22} />
              </span>
              <span>{dest.label}</span>
            </Button>
          ))}
        </nav>
      </div>
    </main>
  );
};
