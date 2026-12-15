import React, { useEffect, useState } from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { DestinationIcon } from '../components/Icons';
import { AskSearchComposer } from './AskSearchComposer';

export type HomeDestination =
  | 'my_work'
  | 'projects'
  | 'library'
  | 'people'
  | 'contacts'
  | 'org_settings';

export interface HomeHubProps {
  role: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  userDisplayName?: string | null;
  now?: Date;
  aiAvailable?: boolean;
  isSubmittingQuery?: boolean;
  onNavigate: (dest: HomeDestination) => void;
  onReviewSubscription?: () => void;
  onSubmitAskSearch: (query: string) => void | Promise<void>;
  recentThreadTitle?: string | null;
  onResumeRecent?: () => void;
}

/**
 * Formal Luminous optional module shortcut tiles (EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional):
 * My Work (Indigo) · Projects (Blue) · Library (Green) · People (Yellow) · Contacts (Orange) · Organisation Settings (Neutral)
 */
export const HOME_DESTINATION_VIBGYOR_TILES: Record<
  HomeDestination,
  {
    background: string;
    hoverBackground: string;
    border: string;
    hoverBorder: string;
    foreground: string;
    spectrum: string;
  }
> = {
  my_work: {
    background: 'var(--cw-tile-my-work-bg, #F3F2FC)',
    hoverBackground: 'var(--cw-tile-my-work-hover-bg, #DCD8FF)',
    border: 'var(--cw-tile-my-work-border, #DCD8FF)',
    hoverBorder: 'var(--cw-tile-my-work-hover-border, #ABA5F5)',
    foreground: 'var(--cw-tile-my-work-fg, #5046C8)',
    spectrum: 'indigo',
  },
  projects: {
    background: 'var(--cw-tile-projects-bg, #EDF5FF)',
    hoverBackground: 'var(--cw-tile-projects-hover-bg, #CCE4FF)',
    border: 'var(--cw-tile-projects-border, #CCE4FF)',
    hoverBorder: 'var(--cw-tile-projects-hover-border, #8ABEFF)',
    foreground: 'var(--cw-tile-projects-fg, #2458AE)',
    spectrum: 'blue',
  },
  library: {
    background: 'var(--cw-tile-library-bg, #EDF8F2)',
    hoverBackground: 'var(--cw-tile-library-hover-bg, #BCEBD5)',
    border: 'var(--cw-tile-library-border, #BCEBD5)',
    hoverBorder: 'var(--cw-tile-library-hover-border, #76D5AC)',
    foreground: 'var(--cw-tile-library-fg, #226C53)',
    spectrum: 'green',
  },
  people: {
    background: 'var(--cw-tile-people-bg, #FFF5D9)',
    hoverBackground: 'var(--cw-tile-people-hover-bg, #FFF0B5)',
    border: 'var(--cw-tile-people-border, #FFF0B5)',
    hoverBorder: 'var(--cw-tile-people-hover-border, #FFE48A)',
    foreground: 'var(--cw-tile-people-fg, #795300)',
    spectrum: 'yellow',
  },
  contacts: {
    background: 'var(--cw-tile-contacts-bg, #FFF1E7)',
    hoverBackground: 'var(--cw-tile-contacts-hover-bg, #FFDEC0)',
    border: 'var(--cw-tile-contacts-border, #FFDEC0)',
    hoverBorder: 'var(--cw-tile-contacts-hover-border, #FFB477)',
    foreground: 'var(--cw-tile-contacts-fg, #9B4C19)',
    spectrum: 'orange',
  },
  org_settings: {
    background: 'var(--cw-tile-settings-bg, #F0F1F4)',
    hoverBackground: 'var(--cw-tile-settings-hover-bg, #E5E7EC)',
    border: 'var(--cw-tile-settings-border, #E5E7EC)',
    hoverBorder: 'var(--cw-tile-settings-hover-border, #858D9B)',
    foreground: 'var(--cw-tile-settings-fg, #424956)',
    spectrum: 'neutral',
  },
};

const CORE_HOME_DESTINATIONS: Array<{
  id: HomeDestination;
  label: string;
}> = [
  { id: 'my_work', label: 'My Work' },
  { id: 'projects', label: 'Projects' },
  { id: 'library', label: 'Library' },
  { id: 'people', label: 'People' },
  { id: 'contacts', label: 'Contacts' }
];

/**
 * Deterministic device-local time-based greeting for resting Home.
 * - Morning:   05:00–11:59
 * - Afternoon: 12:00–16:59
 * - Evening:   17:00–04:59
 * Uses actual personal display name only (never email-only fallback or Organisation name).
 */
export function computeTimeOfDayGreeting(
  displayName?: string | null,
  now: Date = new Date()
): string {
  const hour = now.getHours();
  const salutation =
    hour >= 5 && hour < 12
      ? 'Good morning'
      : hour >= 12 && hour < 17
        ? 'Good afternoon'
        : 'Good evening';

  const trimmed = (displayName ?? '').trim();
  const looksLikeEmailOnly = trimmed.includes('@') && !/\s/.test(trimmed);
  if (!trimmed || looksLikeEmailOnly) {
    return `${salutation}.`;
  }
  return `${salutation}, ${trimmed}.`;
}

/**
 * Minimal centred Home landing surface (Product §4, UX §§1-9, §15 + Approved Polish Revision):
 * - Cohesive centred group: Personalised time-based greeting + Neutral Ask/Search composer + Destination dock.
 * - No Dashboard cards, KPIs, Needs Attention, New Project button, or activity feeds.
 * - Organisation Settings appears only for Admin/Owner; Member variant centres 5 destinations cleanly.
 */
export const HomeHub: React.FC<HomeHubProps> = ({
  role,
  orgLifecycle,
  userDisplayName,
  now,
  aiAvailable = true,
  isSubmittingQuery = false,
  onNavigate,
  onReviewSubscription,
  onSubmitAskSearch,
  recentThreadTitle,
  onResumeRecent
}) => {
  const [clockTick, setClockTick] = useState<Date>(() => now ?? new Date());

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

  const canSeeOrgSettings = role === 'admin' || role === 'owner';
  const destinations = canSeeOrgSettings
    ? [
        ...CORE_HOME_DESTINATIONS,
        { id: 'org_settings' as const, label: 'Organisation Settings' }
      ]
    : CORE_HOME_DESTINATIONS;

  const greeting = computeTimeOfDayGreeting(userDisplayName, now ?? clockTick);

  return (
    <main className="cw-home-stage">
      <div className="cw-home-group">
        {orgLifecycle === 'restricted' ? (
          <div data-testid="restricted-home-banner" style={{ width: '100%', maxWidth: '840px' }}>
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

        <nav
          aria-label="Workspace destinations"
          className="cw-home-dock"
          data-destination-count={destinations.length}
        >
          {destinations.map((dest) => {
            const tile = HOME_DESTINATION_VIBGYOR_TILES[dest.id];
            return (
              <button
                key={dest.id}
                type="button"
                className="cw-home-dest"
                data-testid={`home-dest-${dest.id}`}
                data-spectrum={tile.spectrum}
                onClick={() => onNavigate(dest.id)}
              >
                <span
                  className="cw-home-tile-icon"
                  aria-hidden="true"
                  style={
                    {
                      '--cw-tile-bg': tile.background,
                      '--cw-tile-hover-bg': tile.hoverBackground,
                      '--cw-tile-border': tile.border,
                      '--cw-tile-hover-border': tile.hoverBorder,
                      '--cw-tile-fg': tile.foreground
                    } as React.CSSProperties
                  }
                >
                  <DestinationIcon kind={dest.id} size={24} />
                </span>
                <span>{dest.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </main>
  );
};
