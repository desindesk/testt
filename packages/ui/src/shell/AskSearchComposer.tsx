import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { Sparkle } from '../components/Icons';
import { LoadingSpinner } from '../components/Loading';
import { SpectralEdge } from '../design-system/SpectralEdge';

export interface AskSearchComposerProps {
  variant: 'home' | 'bottom' | 'dashboard';
  placeholder?: string;
  aiAvailable?: boolean;
  isSubmitting?: boolean;
  recentThreadTitle?: string | null;
  onResumeRecent?: () => void;
  onSubmitQuery: (query: string) => void | Promise<void>;
}

export const HOME_ROTATING_PLACEHOLDERS_BASE = [
  'Ask anything or search your workspace...',
  'Find a Project...',
  'Search files and drawings...',
  'Find a Project Note...',
  'Search your Tasks...',
  'Find previous Meeting Minutes...'
] as const;

export const HOME_ROTATING_PLACEHOLDERS_AI = [
  'Brief me on my work...',
  'What needs attention?'
] as const;

export const DASHBOARD_ROTATING_PLACEHOLDERS = [
  'Ask or search this Project…',
  'Search files in this Project...',
  'Find a Project Note...',
  'Search Project Tasks...'
] as const;

const PLACEHOLDER_ROTATE_INTERVAL_MS = 4000;
const PLACEHOLDER_FADE_MS = 220;

function SendUpArrowIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
  );
}

/**
 * Shared neutral Ask / Search composer (Home, Non-Home bottom, Active Conversation, Project Dashboard).
 * - Calm single neutral border with a single accessible focus ring (no rainbow/gradient perimeter).
 * - Compact single-colour upward-arrow Send icon button (replaces "Ask / Search" text button).
 * - Rotating placeholders while empty and unfocused, paused on focus/typing and respecting reduced motion.
 */
export const AskSearchComposer: React.FC<AskSearchComposerProps> = ({
  variant,
  placeholder,
  aiAvailable = true,
  isSubmitting = false,
  recentThreadTitle,
  onResumeRecent,
  onSubmitQuery
}) => {
  const [value, setValue] = useState('');
  const [engaged, setEngaged] = useState(false);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [placeholderFading, setPlaceholderFading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const submitting = isSubmitting || localSubmitting;

  const placeholderList = useMemo(() => {
    if (placeholder) return [placeholder];
    if (variant === 'dashboard') return [...DASHBOARD_ROTATING_PLACEHOLDERS];
    return aiAvailable
      ? [...HOME_ROTATING_PLACEHOLDERS_BASE, ...HOME_ROTATING_PLACEHOLDERS_AI]
      : [...HOME_ROTATING_PLACEHOLDERS_BASE];
  }, [placeholder, variant, aiAvailable]);

  useEffect(() => {
    if (placeholderIndex >= placeholderList.length) {
      setPlaceholderIndex(0);
    }
  }, [placeholderList.length, placeholderIndex]);

  // Rotate placeholders only while empty, unfocused, visible, and motion is not reduced.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (placeholderList.length <= 1 || engaged || value.length > 0) return;

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let fadeTimer: number | null = null;
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setPlaceholderFading(true);
      fadeTimer = window.setTimeout(() => {
        setPlaceholderIndex((prev) => (prev + 1) % placeholderList.length);
        setPlaceholderFading(false);
      }, PLACEHOLDER_FADE_MS);
    }, PLACEHOLDER_ROTATE_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      setPlaceholderFading(false);
    };
  }, [placeholderList.length, engaged, value.length]);

  const activePlaceholder = placeholderList[placeholderIndex] ?? placeholderList[0] ?? 'Ask anything or search your workspace...';
  const permanentInputLabel =
    variant === 'dashboard' ? 'Ask or search this Project' : 'Ask or search workspace';

  const autoSizeTextarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = variant === 'home' ? 112 : 84;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  };

  useEffect(() => {
    autoSizeTextarea(textareaRef.current);
  }, [value, variant]);

  const submitCurrent = async () => {
    const trimmed = value.trim();
    if (!trimmed || submitting) return;
    setLocalSubmitting(true);
    try {
      await onSubmitQuery(trimmed);
      setValue('');
      setEngaged(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    } catch {
      // Preserve entered text on recoverable failure
    } finally {
      setLocalSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCurrent();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submitCurrent();
    }
  };

  const formClass =
    variant === 'home'
      ? 'cw-composer cw-composer--home'
      : 'cw-composer cw-composer--compact';

  const composerForm = (
    <SpectralEdge
      variant={variant === 'home' ? 'animated' : 'static'}
      active={engaged}
      processing={submitting}
      borderRadius={variant === 'home' ? 14 : 12}
      className={variant === 'bottom' ? 'cw-bottom-composer-bar' : undefined}
    >
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label={permanentInputLabel}
        className={formClass}
        data-testid={`ask-search-composer-${variant}`}
      >
        <Sparkle
          size={18}
          style={{
            color: aiAvailable ? 'var(--cw-ai, #7650A8)' : 'var(--cw-text-secondary)',
            flexShrink: 0
          }}
        />
        <div className="cw-composer-input-wrap">
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={400}
            className={`cw-composer-input${placeholderFading ? ' cw-composer-input--fading' : ''}`}
            value={value}
            disabled={submitting}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setEngaged(true)}
            onBlur={() => setEngaged(false)}
            placeholder={activePlaceholder}
            aria-label={permanentInputLabel}
            data-active-placeholder={activePlaceholder}
          />
        </div>
        <button
          type="submit"
          className="cw-composer-send"
          data-testid="ask-search-send-btn"
          aria-label="Send"
          title="Send"
          disabled={!value.trim() || submitting}
        >
          {submitting ? <LoadingSpinner size={15} label="Sending" /> : <SendUpArrowIcon size={16} />}
        </button>
      </form>
    </SpectralEdge>
  );

  if (variant === 'home') {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: 'var(--cw-home-search-max-width, 760px)',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
        onFocus={() => setEngaged(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setEngaged(false);
          }
        }}
      >
        {composerForm}
        {engaged && recentThreadTitle && onResumeRecent ? (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <Button
              variant="ghost"
              size="sm"
              data-testid="home-resume-conversation-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setEngaged(false);
                onResumeRecent();
              }}
            >
              Resume conversation: {recentThreadTitle}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return composerForm;
};
