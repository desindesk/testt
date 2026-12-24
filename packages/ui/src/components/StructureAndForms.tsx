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

export interface HierarchyNode {
  id: string;
  label: string;
  kind: 'section' | 'subsection' | 'project';
  children?: HierarchyNode[];
}

/**
 * The My Projects tree (UX §20.1): names and expand chevrons only, no icons, pictures or counts.
 * A real tree for screen readers. Up and Down move, Right opens or goes in, Left closes or goes out.
 */
export const HierarchyTree: React.FC<{
  nodes: HierarchyNode[];
  selectedProjectId?: string | null;
  onSelectProject: (projectId: string) => void;
}> = ({ nodes, selectedProjectId, onSelectProject }) => {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const tree = useRef<HTMLDivElement>(null);

  const visible: Array<{ node: HierarchyNode; level: number; parentId: string | null }> = [];
  const walk = (list: HierarchyNode[], level: number, parentId: string | null) => list.forEach((node) => {
    visible.push({ node, level, parentId });
    if (node.children && !closed[node.id]) walk(node.children, level + 1, node.id);
  });
  walk(nodes, 1, null);
  const tabStop = [focusedId, selectedProjectId].find((id) => visible.some((v) => v.node.id === id)) ?? visible[0]?.node.id;

  const focus = (id?: string) => id && tree.current?.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)?.focus();
  const setOpen = (id: string, open: boolean) => setClosed((prev) => ({ ...prev, [id]: !open }));
  const onKeyDown = (event: React.KeyboardEvent) => {
    const id = (event.target as HTMLElement).dataset.node;
    const at = visible.findIndex((v) => v.node.id === id);
    const item = visible[at];
    if (!item) return;
    const group = item.node.kind !== 'project';
    const open = group && !closed[item.node.id];
    const act: Record<string, () => void> = {
      ArrowDown: () => focus(visible[at + 1]?.node.id),
      ArrowUp: () => focus(visible[at - 1]?.node.id),
      Home: () => focus(visible[0]?.node.id),
      End: () => focus(visible.at(-1)?.node.id),
      ArrowRight: () => (group && !open ? setOpen(item.node.id, true) : open ? focus(item.node.children?.[0]?.id) : undefined),
      ArrowLeft: () => (open ? setOpen(item.node.id, false) : focus(item.parentId ?? undefined))
    };
    if (!act[event.key]) return;
    event.preventDefault();
    act[event.key]!();
  };

  const renderNode = (node: HierarchyNode, level: number, list: HierarchyNode[], index: number): React.ReactNode => {
    const group = node.kind !== 'project';
    const open = !closed[node.id];
    const active = selectedProjectId === node.id;
    return (
      <div key={node.id} role="none" style={{ paddingInlineStart: level > 1 && group ? 12 : 0 }}>
        <AntButton
          type="text"
          role="treeitem"
          data-node={node.id}
          tabIndex={node.id === tabStop ? 0 : -1}
          aria-level={level}
          aria-setsize={list.length}
          aria-posinset={index + 1}
          aria-expanded={group ? open : undefined}
          aria-selected={active}
          aria-current={active ? 'page' : undefined}
          className={group ? undefined : 'cw-sidebar-tree-btn'}
          onFocus={() => setFocusedId(node.id)}
          onClick={() => (group ? setOpen(node.id, !open) : onSelectProject(node.id))}
          style={group
            ? { justifyContent: 'flex-start', textAlign: 'start', display: 'flex', alignItems: 'center', gap: '4px', width: '100%' }
            : level > 1 ? { paddingInlineStart: '31px' } : undefined}
        >
          {group ? <><ChevronIcon expanded={open} size={12} /><span>{node.label}</span></> : node.label}
        </AntButton>
        {group && open && node.children ? <div role="group">{node.children.map((child, i) => renderNode(child, level + 1, node.children!, i))}</div> : null}
      </div>
    );
  };

  return <div role="tree" aria-label="My Projects" ref={tree} onKeyDown={onKeyDown}>{nodes.map((node, i) => renderNode(node, 1, nodes, i))}</div>;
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
