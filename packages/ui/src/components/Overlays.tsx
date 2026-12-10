import React, { useEffect, useRef, useState } from 'react';
import { Button } from './Button';

export interface MenuItem {
  id: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export const PopoverMenu: React.FC<{
  triggerLabel: React.ReactNode;
  ariaLabel: string;
  header?: React.ReactNode;
  items: MenuItem[];
}> = ({ triggerLabel, ariaLabel, header, items }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const triggerBtn = containerRef.current?.querySelector('button');
        setOpen(false);
        triggerBtn?.focus();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <Button
        variant="ghost"
        size="sm"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        {triggerLabel}
      </Button>
      {open ? (
        <div
          role="menu"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 4px)',
            minWidth: '216px',
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-strong)',
            borderRadius: 'var(--cw-radius-md)',
            boxShadow: 'var(--cw-shadow-md)',
            padding: '4px',
            zIndex: 30
          }}
        >
          {header ? (
            <div
              style={{
                padding: '8px 10px',
                borderBottom: '1px solid var(--cw-border-subtle)',
                marginBottom: '4px'
              }}
            >
              {header}
            </div>
          ) : null}
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className="cw-menu-item"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '7px 10px',
                border: 'none',
                borderRadius: 'var(--cw-radius-sm)',
                background: 'transparent',
                color: item.danger ? 'var(--cw-status-danger-text)' : 'var(--cw-text-primary)',
                font: 'inherit',
                fontSize: '13px',
                cursor: item.disabled ? 'not-allowed' : 'pointer',
                opacity: item.disabled ? 0.5 : 1
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export interface DialogProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const Dialog: React.FC<DialogProps> = ({ open, title, description, onClose, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cw-dialog-title"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.48)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--cw-space-4)',
        zIndex: 50
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          background: 'var(--cw-bg-surface)',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          boxShadow: 'var(--cw-shadow-lg)',
          padding: 'var(--cw-space-6)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--cw-space-4)'
        }}
      >
        <div>
          <h2 id="cw-dialog-title" style={{ margin: 0, fontSize: '17px', fontWeight: 600 }}>
            {title}
          </h2>
          {description ? (
            <p style={{ margin: '6px 0 0', color: 'var(--cw-text-secondary)', fontSize: '13px' }}>
              {description}
            </p>
          ) : null}
        </div>
        {children}
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  consequence: string;
  confirmLabel: string;
  destructive?: boolean;
  requiredTypedMatch?: string;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ open, title, consequence, confirmLabel, destructive, requiredTypedMatch, onCancel, onConfirm }) => {
  const [typed, setTyped] = useState('');
  const canConfirm = !requiredTypedMatch || typed.trim() === requiredTypedMatch.trim();

  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);

  return (
    <Dialog open={open} title={title} description={consequence} onClose={onCancel}>
      {requiredTypedMatch ? (
        <div>
          <label htmlFor="cw-confirm-typed" style={{ display: 'block', fontSize: '13px', marginBottom: '6px' }}>
            Type <strong>{requiredTypedMatch}</strong> to confirm:
          </label>
          <input
            id="cw-confirm-typed"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border-strong)',
              background: 'var(--cw-bg-surface)',
              color: 'var(--cw-text-primary)',
              font: 'inherit'
            }}
          />
        </div>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant={destructive ? 'danger' : 'primary'} disabled={!canConfirm} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
};
