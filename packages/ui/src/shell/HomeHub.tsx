import React, { useEffect, useState } from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { AskSearchComposer } from './AskSearchComposer';

export type HomeDestination =
  | 'my_work'
  | 'projects'
  | 'chat'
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
 * Final minimal centred Home workspace content:
 * - Active Organisation logo (hidden without reserved space if absent/unloaded), current date,
 *   personalised greeting, and combined AI Ask/Search composer.
 * - No widgets, no Customise Home, no standalone launcher tiles, no decorative cards or glows.
 */
export const HomeHub: React.FC<HomeHubProps> = ({
  role,
  orgName,
  orgLogoUrl,
  orgLifecycle,
  preferredDisplayName,
  userDisplayName,
  userEmail,
  now,
  timeZone,
  aiAvailable = true,
  isSubmittingQuery = false,
  onReviewSubscription,
  onSubmitAskSearch,
  recentThreadTitle,
  onResumeRecent
}) => {
  const [clockTick, setClockTick] = useState<Date>(() => now ?? new Date());
  const [logoLoadError, setLogoLoadError] = useState(false);

  useEffect(() => {
    setLogoLoadError(false);
  }, [orgLogoUrl]);

  useEffect(() => {
    if (now) {
      setClockTick(now);
      return;
    }
    const timer = window.setInterval(() => {
      setClockTick(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [now]);

  const effectiveNow = now ?? clockTick;
  const canSeeOrgSettings = role === 'admin' || role === 'owner';
  const trimmedOrgLogoUrl = (orgLogoUrl ?? '').trim();
  const showOrgLogo = Boolean(trimmedOrgLogoUrl) && !logoLoadError;
  const currentDate = formatHomeCurrentDate(effectiveNow, timeZone);
  const greeting = computeTimeOfDayGreeting(
    { preferredDisplayName, userDisplayName, userEmail },
    effectiveNow
  );

  return (
    <div className="cw-home-stage" data-testid="home-workspace">
      {orgLifecycle === 'restricted' ? (
        <div
          data-testid="restricted-home-banner"
          style={{ width: '100%', maxWidth: '730px', marginBottom: 'var(--cw-space-3)' }}
        >
          <SemanticBanner
            tone="advisory"
            announce
            title="This organisation is read-only. You can still view and search existing work."
            action={
              canSeeOrgSettings && onReviewSubscription ? (
                <button
                  type="button"
                  onClick={onReviewSubscription}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--cw-link, #2458AE)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    font: 'inherit'
                  }}
                >
                  Review subscription →
                </button>
              ) : undefined
            }
          />
        </div>
      ) : null}

      <div className="cw-home-group">
        {showOrgLogo ? (
          <div className="cw-home-org-logo-wrap" data-testid="home-org-logo-wrap">
            <img
              src={trimmedOrgLogoUrl}
              alt={orgName?.trim() ? `${orgName.trim()} logo` : 'Organisation logo'}
              data-testid="home-org-logo"
              className="cw-home-org-logo"
              onError={() => setLogoLoadError(true)}
            />
          </div>
        ) : null}

        <div className="cw-home-header-stack">
          <p className="cw-home-date" data-testid="home-date">
            {currentDate}
          </p>
          <h1 className="cw-home-greeting" data-testid="home-greeting">
            {greeting}
          </h1>
        </div>

        <AskSearchComposer
          variant="home"
          aiAvailable={aiAvailable && orgLifecycle !== 'restricted'}
          isSubmitting={isSubmittingQuery}
          recentThreadTitle={recentThreadTitle}
          onResumeRecent={onResumeRecent}
          onSubmitQuery={onSubmitAskSearch}
        />
      </div>
    </div>
  );
};
