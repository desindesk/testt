import React, { useEffect } from 'react';
import { Button, Drawer, FloatButton } from 'antd';
import { CloseIcon, Sparkle } from '../components/Icons';
import { AskSearchComposer } from './AskSearchComposer';

export interface FloatingAISearchProps {
  /** What a question covers from this page. */
  scope?: 'workspace' | 'project';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mobile?: boolean;
  aiAvailable?: boolean;
  isSubmittingQuery?: boolean;
  conversationContent: React.ReactNode;
  onSubmitAskSearch: (query: string) => void | Promise<void>;
}

/**
 * Floating AI & Search launcher (official Ant Design FloatButton) + compact
 * floating panel (or responsive Ant Design Drawer on narrow screens).
 * Keeps the current page visible, preserves active conversation and unsent drafts,
 * and replaces the oversized permanent bottom AI & Search bar.
 */
export const FloatingAISearch: React.FC<FloatingAISearchProps> = ({
  scope = 'workspace',
  open,
  onOpenChange,
  mobile = false,
  aiAvailable = true,
  isSubmittingQuery = false,
  conversationContent,
  onSubmitAskSearch
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const panelBody = (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '12px 14px' }}>
        {conversationContent}
      </div>
      <div style={{ flexShrink: 0, padding: '10px 14px 12px', borderTop: '1px solid var(--cw-border-subtle)' }}>
        <AskSearchComposer
          variant="bottom"
          scope={scope}
          aiAvailable={aiAvailable}
          isSubmitting={isSubmittingQuery}
          onSubmitQuery={onSubmitAskSearch}
        />
      </div>
    </div>
  );

  return (
    <>
      {!open ? (
        <FloatButton
          icon={<Sparkle size={18} style={{ color: 'var(--cw-ai)' }} />}
          tooltip="AI & Search"
          aria-label="Open AI and Search"
          data-testid="floating-ai-search-launcher"
          onClick={() => onOpenChange(true)}
          style={{ insetInlineEnd: 24, insetBlockEnd: 24 }}
        />
      ) : null}

      {mobile ? (
        <Drawer
          open={open}
          title="AI & Search"
          placement="bottom"
          height="78vh"
          onClose={() => onOpenChange(false)}
          styles={{ body: { padding: 0 } }}
        >
          {panelBody}
        </Drawer>
      ) : open ? (
        <section
          aria-label="Floating AI and Search"
          className="cw-ai-panel"
          data-testid="floating-ai-search-panel"
          style={{
            position: 'fixed',
            right: 24,
            bottom: 24,
            width: 'min(420px, calc(100vw - 32px))',
            height: 'min(560px, calc(100dvh - 100px))',
            zIndex: 60,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 'var(--cw-radius-lg)',
            border: '1px solid var(--cw-border-subtle)',
            backgroundColor: 'var(--cw-bg-surface)',
            boxShadow: 'var(--cw-shadow-md)',
            overflow: 'hidden'
          }}
        >
          <header
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderBottom: '1px solid var(--cw-border-subtle)',
              flexShrink: 0
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
              <Sparkle size={16} />
              <span>AI &amp; Search</span>
            </span>
            <Button
              type="text"
              size="small"
              aria-label="Close AI and Search"
              data-testid="floating-ai-search-close"
              icon={<CloseIcon size={15} />}
              onClick={() => onOpenChange(false)}
            />
          </header>
          {panelBody}
        </section>
      ) : null}
    </>
  );
};
