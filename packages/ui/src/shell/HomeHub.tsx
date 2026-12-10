import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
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
  onNavigate: (dest: HomeDestination) => void;
  onReviewSubscription?: () => void;
  onSubmitAskSearch: (query: string) => void;
  recentThreadTitle?: string | null;
  onResumeRecent?: () => void;
}

const CORE_HOME_DESTINATIONS: Array<{ id: HomeDestination; label: string }> = [
  { id: 'my_work', label: 'My Work' },
  { id: 'projects', label: 'Projects' },
  { id: 'library', label: 'Library' },
  { id: 'people', label: 'People' },
  { id: 'contacts', label: 'Contacts' }
];

/**
 * Locked Home landing surface (Product §4, UX §§1-9, §15):
 * - No visible "Home" heading, no persistent primary top nav, no greeting/counts/KPIs/New Project button.
 * - Prominent Ask / Search above fixed destination dock (no resting prompt chips).
 * - Organisation Settings appears only for Admin/Owner with identical visual treatment.
 */
export const HomeHub: React.FC<HomeHubProps> = ({
  role,
  orgLifecycle,
  onNavigate,
  onReviewSubscription,
  onSubmitAskSearch,
  recentThreadTitle,
  onResumeRecent
}) => {
  const canSeeOrgSettings = role === 'admin' || role === 'owner';
  const destinations = canSeeOrgSettings
    ? [...CORE_HOME_DESTINATIONS, { id: 'org_settings' as const, label: 'Organisation Settings' }]
    : CORE_HOME_DESTINATIONS;

  return (
    <main
      style={{
        maxWidth: '960px',
        margin: '0 auto',
        padding: 'clamp(40px, 9vh, 96px) var(--cw-space-6) var(--cw-space-10)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--cw-space-10)'
      }}
    >
      {orgLifecycle === 'restricted' ? (
        <div
          role="status"
          data-testid="restricted-home-banner"
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-status-neutral-bg)',
            border: '1px solid var(--cw-status-neutral-border)',
            color: 'var(--cw-status-neutral-text)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '13px'
          }}
        >
          <span>This organisation is read-only. You can still view and search existing work.</span>
          {canSeeOrgSettings && onReviewSubscription ? (
            <button
              type="button"
              onClick={onReviewSubscription}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--cw-accent-text)',
                fontWeight: 600,
                cursor: 'pointer',
                font: 'inherit'
              }}
            >
              Review subscription →
            </button>
          ) : null}
        </div>
      ) : null}

      <AskSearchComposer
        variant="home"
        recentThreadTitle={recentThreadTitle}
        onResumeRecent={onResumeRecent}
        onSubmitQuery={onSubmitAskSearch}
      />

      <nav aria-label="Workspace destinations" className="cw-home-dock">
        {destinations.map((dest) => (
          <button
            key={dest.id}
            type="button"
            className="cw-home-dest"
            data-testid={`home-dest-${dest.id}`}
            onClick={() => onNavigate(dest.id)}
          >
            <DestinationIcon kind={dest.id} size={30} />
            <span>{dest.label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
};
