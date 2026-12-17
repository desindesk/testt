import React, { useEffect, useState } from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { DestinationIcon } from '../components/Icons';
import { AskSearchComposer } from './AskSearchComposer';
import { useShortcutHints, withShortcutHint, type WorkspaceShortcut } from '../components/workspaceShortcuts';

export type HomeDestination =
  | 'my_work'
  | 'projects'
  | 'library'
  | 'people'
  | 'contacts'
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
      return trimmed;
    }
  }
  return null;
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

  return resolved ? `${salutation}, ${resolved}.` : `${salutation}.`;
}

/**
 * Approved semantic colours for the Home destination row (Equilibrium Enhanced module shortcuts):
 * My Work Indigo · Projects Blue · Library Green · People Yellow · Contacts Orange · Organisation Settings Neutral.
 * Values come from the shared --cw-tile-* tokens, which also carry the Dark appearance.
 */
const TILE_TOKENS: Record<HomeDestination, string> = {
  my_work: 'my-work',
  projects: 'projects',
  library: 'library',
  people: 'people',
  contacts: 'contacts',
  org_settings: 'settings'
};

const tileStyle = (id: HomeDestination) => {
  const t = TILE_TOKENS[id];
  return {
    '--cw-tile-bg': `var(--cw-tile-${t}-bg)`,
    '--cw-tile-hover-bg': `var(--cw-tile-${t}-hover-bg)`,
    '--cw-tile-border': `var(--cw-tile-${t}-border)`,
    '--cw-tile-hover-border': `var(--cw-tile-${t}-hover-border)`,
    '--cw-tile-fg': `var(--cw-tile-${t}-fg)`
  } as React.CSSProperties;
};

const DESTINATION_COMMANDS: Record<HomeDestination, WorkspaceShortcut> = {
  my_work: 'goMyWork', projects: 'goProjects', library: 'goLibrary', people: 'goPeople', contacts: 'goContacts', org_settings: 'goSettings'
};

const CORE_HOME_DESTINATIONS: Array<{ id: HomeDestination; label: string }> = [
  { id: 'my_work', label: 'My Work' },
  { id: 'projects', label: 'Projects' },
  { id: 'library', label: 'Library' },
  { id: 'people', label: 'People' },
  { id: 'contacts', label: 'Contacts' }
];

/** The destinations a person may open from Home. Organisation Settings is for Admins and Owners only. */
export function homeDestinationsFor(role: OrganisationRole): Array<{ id: HomeDestination; label: string }> {
  return role === 'admin' || role === 'owner'
    ? [...CORE_HOME_DESTINATIONS, { id: 'org_settings', label: 'Organisation Settings' }]
    : CORE_HOME_DESTINATIONS;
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
  onResumeRecent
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
                  <button type="button" className="cw-link-button" onClick={onReviewSubscription}>
                    Review subscription →
                  </button>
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

        <nav aria-label="Workspace destinations" className="cw-home-dock" data-destination-count={destinations.length}>
          {destinations.map((dest) => (
            <button
              key={dest.id}
              type="button"
              className="cw-home-dest"
              data-testid={`home-dest-${dest.id}`}
              title={withShortcutHint(dest.label, DESTINATION_COMMANDS[dest.id])}
              onClick={() => onNavigate(dest.id)}
            >
              <span className="cw-home-tile-icon" aria-hidden="true" style={tileStyle(dest.id)}>
                <DestinationIcon kind={dest.id} size={22} />
              </span>
              <span>{dest.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </main>
  );
};
