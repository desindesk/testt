import React, { useLayoutEffect, useRef } from 'react';
import { Tabs as AntTabs } from 'antd';
import { EmptyState, LoadingState, SemanticBanner } from './DesignSystemPrimitives';
import { Button } from './Button';
import { AboutLabel, type AboutId } from '../shell/AboutCard';
import { useLeaveGuard } from './SidePanel';

export interface TabItem {
  id: string;
  label: React.ReactNode;
  testId?: string;
  disabled?: boolean;
  ariaLabel?: string;
  /** Gives the tab an icon, and a card on hover that says what it is for. */
  about?: AboutId;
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
            ) : item.about ? <AboutLabel id={item.about}>{item.label}</AboutLabel> : (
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
 * and asking before the person leaves the page with unsaved changes.
 */
/** What is known about one thing, each name beside its value. With `quiet`, a missing value says so; without it, the row is left out. */
export const Facts: React.FC<{ rows: ReadonlyArray<readonly [string, React.ReactNode]>; quiet?: boolean; testId?: string }> = ({ rows, quiet, testId }) => (
  <dl className="cw-facts" data-testid={testId}>
    {rows.filter(([, value]) => quiet || value).map(([name, value]) => <React.Fragment key={name}><dt>{name}</dt><dd>{value || <span className="cw-quiet">Not set</span>}</dd></React.Fragment>)}
  </dl>
);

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
  const { ask, question } = useLeaveGuard(editing && dirty);

  return (
    <section
      data-unsaved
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
              if (dirty) ask(onCancel);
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
      {question}
    </section>
  );
};
