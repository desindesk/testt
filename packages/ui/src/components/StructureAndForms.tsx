import React, { useLayoutEffect, useRef, useState } from 'react';
import { Tabs as AntTabs, Button as AntButton } from 'antd';
import { EmptyState, LoadingState, SemanticBanner } from './DesignSystemPrimitives';
import { Button } from './Button';
import { ChevronIcon } from './Icons';

export interface TabItem {
  id: string;
  label: React.ReactNode;
  testId?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * Section tabs: the official Ant Design Tabs navigation. Content is rendered by the caller below the tabs,
 * so the Tabs content holder stays empty and hidden; the tab list carries the accessible name.
 */
export const Tabs: React.FC<{
  items: readonly TabItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
  size?: 'small' | 'middle' | 'large';
  testId?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ items, activeId, onSelect, ariaLabel, size = 'middle', testId, className, style }) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = ref.current?.querySelector('[role="tablist"]');
    if (!list) return;
    if (ariaLabel) list.setAttribute('aria-label', ariaLabel);
    else list.removeAttribute('aria-label');
  });
  return (
    <div ref={ref} className={className ? `cw-nav-tabs ${className}` : 'cw-nav-tabs'} data-testid={testId} style={style}>
      <AntTabs
        activeKey={activeId}
        onChange={onSelect}
        size={size}
        items={items.map((item) => ({
          key: item.id,
          disabled: item.disabled,
          label:
            item.testId || item.ariaLabel ? (
              <span data-testid={item.testId} aria-label={item.ariaLabel}>
                {item.label}
              </span>
            ) : (
              item.label
            )
        }))}
      />
    </div>
  );
};

export const ContextualState: React.FC<{
  kind: 'empty' | 'loading' | 'error' | 'unavailable' | 'restricted' | 'partial';
  title: string;
  message: string;
  headingLevel?: 1 | 2 | 3;
  action?: React.ReactNode;
}> = ({ kind, title, message, headingLevel, action }) => {
  const heading =
    headingLevel === 1 ? (
      <h1>{title}</h1>
    ) : headingLevel === 2 ? (
      <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>{title}</h2>
    ) : headingLevel === 3 ? (
      <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>{title}</h3>
    ) : (
      title
    );

  if (kind === 'loading') {
    return (
      <section aria-live="polite" style={{ padding: 'var(--cw-space-5)' }}>
        <LoadingState label={title} />
        {message ? (
          <p style={{ margin: '8px 0 0', textAlign: 'center', color: 'var(--cw-text-secondary)', fontSize: '13px' }}>
            {message}
          </p>
        ) : null}
      </section>
    );
  }

  if (kind === 'empty') {
    return (
      <section aria-live="polite">
        <EmptyState title={heading} description={message} action={action} />
      </section>
    );
  }

  const toneByKind: Record<'error' | 'unavailable' | 'restricted' | 'partial', 'error' | 'warning' | 'advisory'> = {
    error: 'error',
    unavailable: 'warning',
    restricted: 'advisory',
    partial: 'warning'
  };

  return (
    <section aria-live={kind === 'error' ? 'assertive' : 'polite'}>
      <SemanticBanner tone={toneByKind[kind]} title={heading} action={action} announce={kind === 'error'}>
        {message}
      </SemanticBanner>
    </section>
  );
};

/**
 * Structured multi-field form contract (UX §14.1):
 * Explicit Edit -> Save / Cancel, preserving uncommitted edits on failed Save,
 * and guarding dirty navigation with Stay / Discard changes.
 */
export const StructuredFormWrapper: React.FC<{
  title: string;
  editing: boolean;
  dirty: boolean;
  saving?: boolean;
  canEdit?: boolean;
  onStartEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}> = ({ title, editing, dirty, saving, canEdit = true, onStartEdit, onSave, onCancel, children }) => {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  return (
    <section
      style={{
        border: '1px solid var(--cw-border-subtle)',
        background: 'var(--cw-bg-surface)',
        borderRadius: 'var(--cw-radius-lg)',
        padding: 'var(--cw-space-5)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--cw-space-4)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>{title}</h3>
        {!editing && canEdit ? (
          <Button variant="secondary" onClick={onStartEdit}>
            Edit
          </Button>
        ) : null}
      </div>
      {children}
      {editing ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => {
              if (dirty) setConfirmDiscard(true);
              else onCancel();
            }}
          >
            Cancel
          </Button>
          <Button variant="primary" disabled={saving} onClick={onSave}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      ) : null}
      {confirmDiscard ? (
        <SemanticBanner
          tone="warning"
          announce
          title="You have unsaved changes."
          action={
            <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
              <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>
                Stay
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setConfirmDiscard(false);
                  onCancel();
                }}
              >
                Discard changes
              </Button>
            </div>
          }
        />
      ) : null}
    </section>
  );
};
