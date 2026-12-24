import React, { useCallback, useEffect, useRef } from 'react';
import { Button } from 'antd';
import { CloseIcon, Sparkle } from '../components/Icons';
import { AskSearchComposer } from './AskSearchComposer';
import { type AICompanionMode } from './adaptiveHomeMotion';

export interface PersistentAICompanionProps {
  mode: AICompanionMode;
  /** What a question covers from this page. */
  scope?: 'workspace' | 'project';
  threadTitle?: string | null;
  aiAvailable?: boolean;
  isSubmittingQuery?: boolean;
  conversationContent: React.ReactNode;
  conversationScrollKey?: string | number;
  onExpandToggle: () => void;
  onMinimize: () => void;
  onClose: () => void;
  onReopen: () => void;
  onSubmitAskSearch: (query: string) => void | Promise<void>;
}

/**
 * Persistent Adaptive AI Companion:
 * - Docked (~36% desktop width, 320px-600px) or Expanded (~55% desktop width) right-side panel
 * - Minimized -> labelled floating AI pill at bottom-right
 * - Closed -> compact floating AI icon at bottom-right
 * - Clicking either floating control reopens the exact same conversation
 * - Independent scrolling with intelligent bottom-follow
 */
export const PersistentAICompanionPanel: React.FC<PersistentAICompanionProps> = ({
  mode,
  scope = 'workspace',
  threadTitle,
  aiAvailable = true,
  isSubmittingQuery = false,
  conversationContent,
  conversationScrollKey,
  onExpandToggle,
  onMinimize,
  onClose,
  onSubmitAskSearch
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const autoFollowRef = useRef(true);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    autoFollowRef.current = distanceFromBottom <= 48;
  }, []);

  useEffect(() => {
    if ((mode !== 'docked' && mode !== 'expanded') || !autoFollowRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [mode, conversationScrollKey]);

  if (mode !== 'docked' && mode !== 'expanded') return null;

  const isExpanded = mode === 'expanded';

  return (
    <aside
      className={`cw-ai-companion ${isExpanded ? 'cw-ai-companion--expanded' : 'cw-ai-companion--docked'}`}
      aria-label="Persistent AI and Search companion"
      data-testid="ai-companion-panel"
      data-companion-mode={mode}
    >
      <header className="cw-ai-companion-header">
        <div className="cw-ai-companion-title-group">
          <span className="cw-ai-badge" aria-hidden="true">
            <Sparkle size={15} />
          </span>
          <div className="cw-ai-companion-titles">
            <span className="cw-ai-companion-title">AI &amp; Search</span>
            {threadTitle ? (
              <span className="cw-ai-companion-subtitle" title={threadTitle}>
                {threadTitle}
              </span>
            ) : null}
          </div>
        </div>

        <div className="cw-ai-companion-actions">
          <Button
            type="text"
            size="small"
            className="cw-ai-companion-action-btn"
            aria-label={isExpanded ? 'Restore companion width' : 'Expand companion width'}
            title={isExpanded ? 'Restore width' : 'Expand width'}
            data-testid="ai-companion-expand-btn"
            onClick={onExpandToggle}
          >
            {isExpanded ? 'Restore' : 'Expand'}
          </Button>
          <Button
            type="text"
            size="small"
            className="cw-ai-companion-action-btn"
            aria-label="Minimize AI companion"
            title="Minimize"
            data-testid="ai-companion-minimize-btn"
            onClick={onMinimize}
          >
            —
          </Button>
          <Button
            type="text"
            size="small"
            className="cw-ai-companion-action-btn"
            aria-label="Close AI companion"
            title="Close"
            data-testid="ai-companion-close-btn"
            icon={<CloseIcon size={15} />}
            onClick={onClose}
          />
        </div>
      </header>

      <div
        ref={scrollRef}
        className="cw-ai-companion-scroll"
        data-testid="ai-companion-scroll"
        onScroll={handleScroll}
      >
        {conversationContent}
      </div>

      <div className="cw-ai-companion-composer">
        <AskSearchComposer
          scope={scope}
          variant="bottom"
          aiAvailable={aiAvailable}
          isSubmitting={isSubmittingQuery}
          onSubmitQuery={onSubmitAskSearch}
        />
      </div>
    </aside>
  );
};

export interface PersistentAICompanionFloatingProps {
  mode: AICompanionMode;
  isProcessing?: boolean;
  onReopen: () => void;
}

export const PersistentAICompanionFloating: React.FC<PersistentAICompanionFloatingProps> = ({
  mode,
  isProcessing = false,
  onReopen
}) => {
  if (mode === 'minimized') {
    return (
      <button
        type="button"
        className="cw-ai-floating cw-ai-floating--pill"
        aria-label="Reopen AI and Search conversation"
        title="Reopen AI & Search"
        data-testid="ai-companion-floating-pill"
        data-processing={isProcessing || undefined}
        onClick={onReopen}
      >
        <Sparkle size={18} style={{ color: 'var(--cw-ai)' }} />
        <span>AI &amp; Search</span>
      </button>
    );
  }

  if (mode === 'closed') {
    return (
      <button
        type="button"
        className="cw-ai-floating cw-ai-floating--icon"
        aria-label="Reopen AI and Search conversation"
        title="Reopen AI & Search"
        data-testid="ai-companion-floating-icon"
        data-processing={isProcessing || undefined}
        onClick={onReopen}
      >
        <Sparkle size={20} style={{ color: 'var(--cw-ai)' }} />
      </button>
    );
  }

  return null;
};
