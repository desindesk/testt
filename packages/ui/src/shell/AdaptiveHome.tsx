import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from 'antd';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { CloseIcon, DestinationIcon, Sparkle } from '../components/Icons';
import { useShortcutHints, withShortcutHint, type WorkspaceShortcut } from '../components/workspaceShortcuts';
import { AskSearchComposer } from './AskSearchComposer';
import { computeTimeOfDayGreeting, homeDestinationsFor, type HomeDestination } from './HomeHub';
import {
  ADAPTIVE_HOME_MOTION,
  captureFlipSnapshot,
  prefersReducedMotion,
  runAdaptiveHomeFlip,
  type AdaptiveHomePhase,
  type FlipRectSnapshot
} from './adaptiveHomeMotion';

const DESTINATION_COMMANDS: Partial<Record<HomeDestination, WorkspaceShortcut>> = {
  my_work: 'goMyWork',
  projects: 'goProjects',
  library: 'goLibrary',
  chat: 'goChat',
  people: 'goPeople',
  contacts: 'goContacts',
  org_settings: 'goSettings'
};

export interface AdaptiveHomeProps {
  role: OrganisationRole;
  orgName?: string | null;
  orgLogoUrl?: string | null;
  orgLifecycle: OrganisationLifecycle;
  preferredDisplayName?: string | null;
  userDisplayName?: string | null;
  userEmail?: string | null;
  now?: Date;
  aiAvailable?: boolean;
  isSubmittingQuery?: boolean;
  conversationActive: boolean;
  /** One quiet line or offer under the search field, shown only at rest. */
  belowSearch?: React.ReactNode;
  onActivateConversation: () => void;
  onCloseConversation: () => void;
  onNavigate: (destination: HomeDestination) => void;
  onReviewSubscription?: () => void;
  onSubmitAskSearch: (query: string) => void | Promise<void>;
  recentThreadTitle?: string | null;
  onResumeRecent?: () => void;
  conversationContent: React.ReactNode;
  conversationScrollKey?: string | number;
}

/**
 * Adaptive Home — Option 03 (420ms Hybrid Fluid Transformation).
 *
 * State flow:
 *   RESTING -> COMPOSING -> VALID SUBMISSION -> OPENING -> ACTIVE -> CLOSING -> RESTING
 *
 * - Clicking, tapping, focusing, typing or editing NEVER activates Layout 18.
 * - Valid submission dispatches the authoritative request immediately and begins
 *   the 420ms FLIP transformation into Layout 18 (~1/3 left nav, ~2/3 right conversation).
 * - Explicit "Continue your conversation" resumes without resending.
 * - Close button or Escape triggers the 420ms reverse transformation, preserves
 *   conversation history and drafts, and restores focus without reopening.
 */
export const AdaptiveHome: React.FC<AdaptiveHomeProps> = ({
  role,
  orgName: _orgName,
  orgLogoUrl: _orgLogoUrl,
  orgLifecycle,
  preferredDisplayName,
  userDisplayName,
  userEmail,
  now,
  aiAvailable = true,
  isSubmittingQuery = false,
  conversationActive,
  onActivateConversation,
  onCloseConversation,
  onNavigate,
  onReviewSubscription,
  onSubmitAskSearch,
  recentThreadTitle,
  onResumeRecent,
  conversationContent,
  conversationScrollKey,
  belowSearch
}) => {
  useShortcutHints();
  const rootRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const flipSnapshotRef = useRef<FlipRectSnapshot | null>(null);
  const activeAnimationsRef = useRef<Animation[]>([]);
  const phaseTimerRef = useRef<number | null>(null);
  const autoFollowRef = useRef(true);
  const restoringFocusRef = useRef(false);

  const [phase, setPhase] = useState<AdaptiveHomePhase>(() => (conversationActive ? 'active' : 'resting'));
  const [composerFocused, setComposerFocused] = useState(false);
  const greeting = computeTimeOfDayGreeting({ preferredDisplayName, userDisplayName, userEmail }, now);

  const isExpanded = conversationActive;
  const canSeeOrgSettings = role === 'admin' || role === 'owner';
  const destinations = homeDestinationsFor(role);

  const clearPhaseTimer = useCallback(() => {
    if (phaseTimerRef.current !== null) {
      window.clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
  }, []);

  // Synchronise external conversationActive changes with phase + FLIP animation
  const prevActiveRef = useRef(conversationActive);
  useLayoutEffect(() => {
    const prevActive = prevActiveRef.current;
    if (prevActive === conversationActive) return;
    prevActiveRef.current = conversationActive;

    clearPhaseTimer();
    const reduced = prefersReducedMotion();
    const duration = conversationActive ? ADAPTIVE_HOME_MOTION.openingMs : ADAPTIVE_HOME_MOTION.closingMs;

    if (flipSnapshotRef.current) {
      runAdaptiveHomeFlip(rootRef.current, flipSnapshotRef.current, duration, activeAnimationsRef.current);
      flipSnapshotRef.current = null;
    }

    if (reduced) {
      setPhase(conversationActive ? 'active' : 'resting');
      if (!conversationActive) {
        restoringFocusRef.current = true;
        const input = rootRef.current?.querySelector<HTMLTextAreaElement>('textarea');
        input?.focus({ preventScroll: true });
        window.setTimeout(() => {
          restoringFocusRef.current = false;
        }, 50);
      }
      return;
    }

    setPhase(conversationActive ? 'opening' : 'closing');
    phaseTimerRef.current = window.setTimeout(() => {
      phaseTimerRef.current = null;
      setPhase(conversationActive ? 'active' : 'resting');
      if (!conversationActive) {
        restoringFocusRef.current = true;
        const input = rootRef.current?.querySelector<HTMLTextAreaElement>('textarea');
        input?.focus({ preventScroll: true });
        window.setTimeout(() => {
          restoringFocusRef.current = false;
        }, 50);
      }
    }, duration);
  }, [conversationActive, clearPhaseTimer]);

  useEffect(() => {
    return () => {
      clearPhaseTimer();
      while (activeAnimationsRef.current.length > 0) {
        try {
          activeAnimationsRef.current.pop()?.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [clearPhaseTimer]);

  // Escape closes active workspace unless a nested dialog/menu is open
  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof Element && target.closest('[role="dialog"], [role="menu"], .ant-modal, .ant-dropdown, .ant-popover')) {
        return;
      }
      flipSnapshotRef.current = captureFlipSnapshot(rootRef.current);
      onCloseConversation();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded, onCloseConversation]);

  // Enhancement 10: Intelligent Conversation Scrolling
  const handleConversationScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    autoFollowRef.current = distanceFromBottom <= 48;
  }, []);

  useEffect(() => {
    if (!isExpanded || !autoFollowRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [isExpanded, conversationScrollKey]);

  const handleValidSubmit = useCallback(
    (query: string) => {
      const trimmed = query.trim();
      if (!trimmed) return;
      if (!isExpanded) {
        flipSnapshotRef.current = captureFlipSnapshot(rootRef.current);
        onActivateConversation();
      }
      autoFollowRef.current = true;
      // Dispatch immediately and independently of the 420ms animation
      return onSubmitAskSearch(trimmed);
    },
    [isExpanded, onActivateConversation, onSubmitAskSearch]
  );

  const handleResumeRecent = useCallback(() => {
    if (!onResumeRecent) return;
    if (!isExpanded) {
      flipSnapshotRef.current = captureFlipSnapshot(rootRef.current);
    }
    autoFollowRef.current = true;
    onResumeRecent();
  }, [isExpanded, onResumeRecent]);

  const handleCloseClick = useCallback(() => {
    flipSnapshotRef.current = captureFlipSnapshot(rootRef.current);
    onCloseConversation();
  }, [onCloseConversation]);

  const handleComposerFocusCapture = useCallback(() => {
    setComposerFocused(true);
    if (!isExpanded && !restoringFocusRef.current) {
      setPhase('composing');
    }
  }, [isExpanded]);

  const handleComposerBlurCapture = useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setComposerFocused(false);
      if (!isExpanded) {
        setPhase('resting');
      }
    },
    [isExpanded]
  );

  const isAnimating = phase === 'opening' || phase === 'closing';

  const navElements = (
    <nav
      aria-label="Workspace destinations"
      className={isExpanded ? 'cw-adaptive-nav cw-adaptive-nav--vertical' : 'cw-home-dock cw-adaptive-nav cw-adaptive-nav--horizontal'}
      data-destination-count={destinations.length}
      data-testid="adaptive-home-nav"
    >
      {destinations.map((dest) => (
        <Button
          type="text"
          key={dest.id}
          className={isExpanded ? 'cw-home-dest cw-adaptive-dest cw-adaptive-dest--vertical' : 'cw-home-dest cw-adaptive-dest'}
          data-flip-nav-id={dest.id}
          data-testid={`home-dest-${dest.id}`}
          title={DESTINATION_COMMANDS[dest.id] ? withShortcutHint(dest.label, DESTINATION_COMMANDS[dest.id]!) : dest.label}
          onClick={() => onNavigate(dest.id)}
        >
          <span className="cw-home-tile-icon" aria-hidden="true">
            <DestinationIcon kind={dest.id} size={22} />
          </span>
          <span className="cw-adaptive-dest-label">{dest.label}</span>
        </Button>
      ))}
    </nav>
  );

  const composerElement = (
    <div
      className="cw-adaptive-composer-slot"
      data-flip-composer="true"
      data-focused={composerFocused || undefined}
      onFocusCapture={handleComposerFocusCapture}
      onBlurCapture={handleComposerBlurCapture}
    >
      <AskSearchComposer
        variant={isExpanded ? 'bottom' : 'home'}
        aiAvailable={aiAvailable && orgLifecycle !== 'restricted'}
        isSubmitting={isSubmittingQuery}
        recentThreadTitle={null}
        onResumeRecent={undefined}
        onSubmitQuery={handleValidSubmit}
      />
      {!isExpanded && recentThreadTitle && onResumeRecent ? (
        <div className="cw-adaptive-resume-wrap">
          <Button
            type="text"
            className="cw-link-button"
            data-testid="home-resume-conversation-btn"
            onClick={handleResumeRecent}
          >
            Continue your conversation: {recentThreadTitle}
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <main
      ref={rootRef}
      className={`cw-adaptive-home ${isExpanded ? 'cw-adaptive-home--active' : 'cw-adaptive-home--resting'}`}
      data-testid="home-workspace"
      data-home-layout="adaptive_home"
      data-adaptive-phase={phase}
      data-animating={isAnimating || undefined}
    >
      <div className="cw-home-stage cw-adaptive-resting-stage" data-testid="adaptive-home-resting" aria-hidden={isExpanded || undefined}>
        <div className="cw-home-group cw-adaptive-resting-group cw-layout08-group">
          {orgLifecycle === 'restricted' ? (
            <div data-testid="restricted-home-banner" style={{ width: '100%', maxWidth: '840px' }}>
              <SemanticBanner
                tone="advisory"
                announce
                title="This organisation is read-only. You can still view and search existing work."
                action={
                  canSeeOrgSettings && onReviewSubscription ? (
                    <Button type="text" className="cw-link-button" onClick={onReviewSubscription}>
                      Review subscription →
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : null}

          <div className="cw-adaptive-branding" data-testid="adaptive-home-branding">
            {_orgName ? (
              <div
                className="cw-home-org-title"
                data-testid="home-org-name-centered"
                style={{
                  fontSize: 'clamp(13px, 1.1vw, 15px)',
                  fontWeight: 600,
                  color: 'var(--cw-text-secondary)',
                  textAlign: 'center',
                  marginBottom: 4
                }}
              >
                {_orgName}
              </div>
            ) : null}
            <h1 className="cw-home-greeting" data-testid="home-greeting">
              {greeting}
            </h1>
          </div>

          <div className="cw-layout08-composer-wrap">{composerElement}</div>
          {belowSearch}
          <div className="cw-layout08-nav-grid">{navElements}</div>
        </div>
      </div>

      {isExpanded ? (
        <div
          className="cw-layout08-backdrop"
          data-testid="home-layout08-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseClick();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="AI and Search conversation"
            className="cw-layout08-modal"
            data-testid="adaptive-home-layout18"
          >
            <header className="cw-adaptive-conv-header">
              <div className="cw-adaptive-conv-title">
                <span className="cw-ai-badge" aria-hidden="true">
                  <Sparkle size={15} />
                </span>
                <span>AI &amp; Search</span>
              </div>
              <Button
                type="text"
                className="cw-adaptive-close-btn"
                aria-label="Close conversation"
                data-testid="adaptive-home-close"
                icon={<CloseIcon size={16} />}
                onClick={handleCloseClick}
              />
            </header>

            <div
              ref={scrollRef}
              className="cw-adaptive-conv-scroll"
              data-testid="adaptive-home-scroll"
              onScroll={handleConversationScroll}
            >
              {conversationContent}
            </div>

            <div className="cw-adaptive-conv-composer">
              <AskSearchComposer
                variant="bottom"
                aiAvailable={aiAvailable && orgLifecycle !== 'restricted'}
                isSubmitting={isSubmittingQuery}
                onSubmitQuery={onSubmitAskSearch}
              />
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
};

export interface SplitLauncherHomeProps {
  role: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  aiAvailable?: boolean;
  isSubmittingQuery?: boolean;
  onNavigate: (destination: HomeDestination) => void;
  onSubmitAskSearch: (query: string) => void | Promise<void>;
  conversationContent: React.ReactNode;
}

/**
 * Option 02 — Split Launcher: Permanent left navigation grid and inline AI workspace.
 */
export const SplitLauncherHome: React.FC<SplitLauncherHomeProps> = ({
  role,
  orgLifecycle,
  aiAvailable = true,
  isSubmittingQuery = false,
  onNavigate,
  onSubmitAskSearch,
  conversationContent
}) => {
  useShortcutHints();
  const destinations = homeDestinationsFor(role);

  return (
    <main className="cw-adaptive-home cw-adaptive-home--active" data-testid="home-workspace" data-home-layout="split_launcher">
      <div className="cw-adaptive-layout18">
        <aside className="cw-adaptive-left" aria-label="Primary navigation">
          <nav aria-label="Workspace destinations" className="cw-adaptive-nav cw-adaptive-nav--vertical" data-destination-count={destinations.length}>
            {destinations.map((dest) => (
              <Button
                type="text"
                key={dest.id}
                className="cw-home-dest cw-adaptive-dest cw-adaptive-dest--vertical"
                data-testid={`home-dest-${dest.id}`}
                title={DESTINATION_COMMANDS[dest.id] ? withShortcutHint(dest.label, DESTINATION_COMMANDS[dest.id]!) : dest.label}
                onClick={() => onNavigate(dest.id)}
              >
                <span className="cw-home-tile-icon" aria-hidden="true">
                  <DestinationIcon kind={dest.id} size={22} />
                </span>
                <span className="cw-adaptive-dest-label">{dest.label}</span>
              </Button>
            ))}
          </nav>
        </aside>
        <div className="cw-adaptive-divider" role="separator" aria-orientation="vertical" />
        <section className="cw-adaptive-right" aria-label="AI and Search workspace">
          <header className="cw-adaptive-conv-header">
            <div className="cw-adaptive-conv-title">
              <span className="cw-ai-badge" aria-hidden="true">
                <Sparkle size={15} />
              </span>
              <span>AI &amp; Search</span>
            </div>
          </header>
          <div className="cw-adaptive-conv-scroll">{conversationContent}</div>
          <div className="cw-adaptive-conv-composer">
            <AskSearchComposer
              variant="bottom"
              aiAvailable={aiAvailable && orgLifecycle !== 'restricted'}
              isSubmitting={isSubmittingQuery}
              onSubmitQuery={onSubmitAskSearch}
            />
          </div>
        </section>
      </div>
    </main>
  );
};
