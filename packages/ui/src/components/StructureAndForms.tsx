import React, { useState } from 'react';
import { Button } from './Button';
import { ChevronIcon } from './Icons';

export interface TabItem {
  id: string;
  label: string;
}

export const Tabs: React.FC<{
  items: TabItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
}> = ({ items, activeId, onSelect, ariaLabel }) => (
  <div
    role="tablist"
    aria-label={ariaLabel}
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      gap: 'var(--cw-space-2)',
      borderBottom: '1px solid var(--cw-border-subtle)'
    }}
  >
    {items.map((item) => {
      const selected = item.id === activeId;
      return (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={selected}
          onClick={() => onSelect(item.id)}
          style={{
            padding: '8px 12px',
            border: 'none',
            borderBottom: `2px solid ${selected ? 'var(--cw-accent-primary)' : 'transparent'}`,
            background: 'transparent',
            color: selected ? 'var(--cw-text-primary)' : 'var(--cw-text-secondary)',
            font: 'inherit',
            fontWeight: selected ? 600 : 500,
            cursor: 'pointer'
          }}
        >
          {item.label}
        </button>
      );
    })}
  </div>
);

export interface HierarchyNode {
  id: string;
  label: string;
  kind: 'section' | 'subsection' | 'project';
  children?: HierarchyNode[];
}

/**
 * Shared hierarchy tree adhering strictly to UX §20.1:
 * Left sidebar My Projects tree shows names and expand chevrons ONLY
 * (zero folder/file icons, thumbnails, metadata, or counts).
 */
export const HierarchyTree: React.FC<{
  nodes: HierarchyNode[];
  selectedProjectId?: string | null;
  onSelectProject: (projectId: string) => void;
}> = ({ nodes, selectedProjectId, onSelectProject }) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const renderNode = (node: HierarchyNode, depth: number) => {
    const isGroup = node.kind === 'section' || node.kind === 'subsection';
    const isOpen = expanded[node.id] ?? true;

    if (isGroup) {
      return (
        <div key={node.id} style={{ paddingLeft: `${depth * 12}px` }}>
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setExpanded((prev) => ({ ...prev, [node.id]: !isOpen }))}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              width: '100%',
              padding: '4px 6px',
              border: 'none',
              background: 'transparent',
              color: 'var(--cw-text-secondary)',
              font: 'inherit',
              fontSize: '12px',
              fontWeight: 600,
              textAlign: 'left',
              cursor: 'pointer'
            }}
          >
            <ChevronIcon expanded={isOpen} size={12} />
            <span>{node.label}</span>
          </button>
          {isOpen && node.children ? node.children.map((child) => renderNode(child, depth + 1)) : null}
        </div>
      );
    }

    const active = selectedProjectId === node.id;
    return (
      <button
        key={node.id}
        type="button"
        onClick={() => onSelectProject(node.id)}
        style={{
          display: 'block',
          width: '100%',
          padding: `5px 8px 5px ${depth * 12 + 18}px`,
          border: 'none',
          borderRadius: 'var(--cw-radius-sm)',
          background: active ? 'var(--cw-bg-active-soft)' : 'transparent',
          color: active ? 'var(--cw-accent-text)' : 'var(--cw-text-primary)',
          font: 'inherit',
          fontSize: '13px',
          fontWeight: active ? 600 : 400,
          textAlign: 'left',
          cursor: 'pointer'
        }}
      >
        {node.label}
      </button>
    );
  };

  return <div role="tree">{nodes.map((node) => renderNode(node, 0))}</div>;
};

export const SidePanel: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, onClose, children }) => {
  if (!open) return null;
  return (
    <aside
      aria-label={title}
      style={{
        width: 'min(420px, 100%)',
        background: 'var(--cw-bg-surface)',
        borderLeft: '1px solid var(--cw-border-subtle)',
        padding: 'var(--cw-space-5)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--cw-space-4)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>{title}</h3>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      {children}
    </aside>
  );
};

export const ContextualState: React.FC<{
  kind: 'empty' | 'loading' | 'error' | 'unavailable' | 'restricted' | 'partial';
  title: string;
  message: string;
  headingLevel?: 1 | 2 | 3;
  action?: React.ReactNode;
}> = ({ kind, title, message, headingLevel, action }) => {
  const borderByKind: Record<typeof kind, string> = {
    empty: 'var(--cw-border-subtle)',
    loading: 'var(--cw-border-subtle)',
    error: 'var(--cw-status-danger-border)',
    unavailable: 'var(--cw-status-warning-border)',
    restricted: 'var(--cw-status-neutral-border)',
    partial: 'var(--cw-status-warning-border)'
  };
  return (
    <section
      aria-live={kind === 'error' ? 'assertive' : 'polite'}
      style={{
        border: `1px solid ${borderByKind[kind]}`,
        background: 'var(--cw-bg-surface)',
        borderRadius: 'var(--cw-radius-lg)',
        padding: 'var(--cw-space-5)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--cw-space-2)'
      }}
    >
      {headingLevel === 1 ? (
        <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>{title}</h1>
      ) : headingLevel === 2 ? (
        <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>{title}</h2>
      ) : headingLevel === 3 ? (
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>{title}</h3>
      ) : (
        <strong style={{ fontSize: '14px' }}>{title}</strong>
      )}
      <p style={{ margin: 0, color: 'var(--cw-text-secondary)', fontSize: '13px' }}>{message}</p>
      {action ? <div style={{ marginTop: 'var(--cw-space-2)' }}>{action}</div> : null}
    </section>
  );
};

export const ToastUndoBanner: React.FC<{
  message: string;
  onUndo?: () => void;
  onDismiss: () => void;
}> = ({ message, onUndo, onDismiss }) => (
  <div
    role="status"
    style={{
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      background: 'var(--cw-text-primary)',
      color: 'var(--cw-bg-surface)',
      borderRadius: 'var(--cw-radius-md)',
      padding: '10px 14px',
      boxShadow: 'var(--cw-shadow-lg)',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      zIndex: 60
    }}
  >
    <span style={{ fontSize: '13px' }}>{message}</span>
    {onUndo ? (
      <button
        type="button"
        onClick={onUndo}
        style={{
          background: 'transparent',
          border: 'none',
          color: '#93c5fd',
          fontWeight: 600,
          cursor: 'pointer',
          font: 'inherit'
        }}
      >
        Undo
      </button>
    ) : null}
    <button
      type="button"
      aria-label="Dismiss"
      onClick={onDismiss}
      style={{
        background: 'transparent',
        border: 'none',
        color: 'inherit',
        cursor: 'pointer',
        font: 'inherit'
      }}
    >
      ×
    </button>
  </div>
);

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
          <Button variant="secondary" size="sm" onClick={onStartEdit}>
            Edit
          </Button>
        ) : null}
      </div>
      {children}
      {editing ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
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
        <div
          role="alert"
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-status-warning-bg)',
            border: '1px solid var(--cw-status-warning-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <span style={{ fontSize: '13px', color: 'var(--cw-status-warning-text)' }}>
            You have unsaved changes.
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button size="sm" variant="secondary" onClick={() => setConfirmDiscard(false)}>
              Stay
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setConfirmDiscard(false);
                onCancel();
              }}
            >
              Discard changes
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
};
