import { anchorPanelEnd } from './anchorPanel';
import { useTemporaryOverlay } from './useTemporaryOverlay';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Input } from 'antd';
import { Button } from './Button';

export interface MenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  clipboardShortcut?: 'C' | 'X' | 'V';
  /** The Delete key runs this item. Use it only for a removal that is safe or that asks before acting. */
  deleteShortcut?: boolean;
  testId?: string;
  onSelect: () => void;
}

/** Arrow, Home and End movement shared by every menu surface. */
function moveMenuFocus(event: React.KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role^="menuitem"]:not(:disabled)'));
  if (buttons.length === 0) return;
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const last = buttons.length - 1;
  let next = 0;
  if (event.key === 'End') next = last;
  if (event.key === 'ArrowDown') next = (current + 1) % buttons.length;
  if (event.key === 'ArrowUp') next = current <= 0 ? last : current - 1;
  buttons[next]?.focus();
}

export const PopoverMenu: React.FC<{
  triggerLabel: React.ReactNode | ((open: boolean) => React.ReactNode);
  triggerClassName?: string;
  triggerTitle?: string;
  menuWidth?: number;
  inlineAfter?: { id: string; content: React.ReactNode };
  ariaLabel: string;
  header?: React.ReactNode;
  items: MenuItem[];
}> = ({ triggerLabel, triggerClassName, triggerTitle, menuWidth = 240, inlineAfter, ariaLabel, header, items }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>('button[role^="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
  }, [open]);

  useTemporaryOverlay(open, {
    contains: (path) => containerRef.current !== null && path.includes(containerRef.current),
    dismiss: (reason) => {
      if (reason === 'escape') containerRef.current?.querySelector('button')?.focus();
      setOpen(false);
    }
  });

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', display: 'inline-block' }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Button
        className={triggerClassName}
        variant="ghost"
        size="sm"
        aria-label={ariaLabel}
        title={triggerTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        {typeof triggerLabel === 'function' ? triggerLabel(open) : triggerLabel}
      </Button>
      {open ? (
        <div
          ref={anchorPanelEnd}
          style={{
            position: 'absolute',
            width: menuWidth,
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
          <div ref={menuRef} role="menu" aria-label={ariaLabel} onKeyDown={moveMenuFocus}>
          {items.map((item) => (
            <React.Fragment key={item.id}>
            <button
              type="button"
              role="menuitem"
              data-testid={item.testId}
              className={item.danger ? 'cw-menu-item cw-menu-item--danger' : 'cw-menu-item'}
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--cw-space-2)',
                width: '100%',
                textAlign: 'left',
                padding: '7px 10px',
                border: 'none',
                borderRadius: 'var(--cw-radius-sm)',
                background: 'transparent',
                color: item.danger ? 'var(--cw-danger, #A92E43)' : 'var(--cw-text-primary)',
                font: 'inherit',
                fontSize: '13px',
                cursor: item.disabled ? 'not-allowed' : 'pointer',
                opacity: item.disabled ? 0.5 : 1
              }}
            >
              {item.icon ? <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>{item.icon}</span> : null}
              <span>{item.label}</span>
            </button>
            {inlineAfter?.id === item.id ? inlineAfter.content : null}
            </React.Fragment>
          ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export function contextMenuKeyboardAnchor(event: React.KeyboardEvent<HTMLElement>) {
  if (event.target !== event.currentTarget || event.repeat ||
    !((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu')) return null;
  event.preventDefault();
  const bounds = event.currentTarget.getBoundingClientRect();
  return { x: bounds.left + Math.min(bounds.width / 2, 160), y: bounds.top + bounds.height / 2 };
}

export function runSelectionShortcut(
  event: React.KeyboardEvent<HTMLElement>,
  selectVisible: () => void,
  clear: () => void
): boolean {
  if (event.target !== event.currentTarget || event.nativeEvent.isComposing || event.defaultPrevented) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    clear();
    return true;
  }
  const modifier = /Mac/.test(navigator.platform) ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!modifier || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'a' || window.getSelection()?.toString()) return false;
  event.preventDefault();
  selectVisible();
  return true;
}

export function runContextActionShortcut(
  event: React.KeyboardEvent<HTMLElement>,
  getItems: () => MenuItem[],
  clipboardAvailable = true
): boolean {
  if (event.target !== event.currentTarget || event.repeat || event.nativeEvent.isComposing ||
    event.altKey || event.shiftKey) return false;
  const mac = /Mac/.test(navigator.platform);
  const rename = event.key === 'F2' && !event.ctrlKey && !event.metaKey;
  const remove = event.key === 'Delete' && !event.ctrlKey && !event.metaKey;
  const key = event.key.toUpperCase();
  const clipboard = clipboardAvailable && (mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) &&
    (key === 'C' || key === 'X' || key === 'V');
  if (!rename && !remove && !clipboard) return false;
  if (clipboard && window.getSelection()?.toString()) return false;
  const action = getItems().find((item) => !item.disabled &&
    (rename ? item.id === 'rename' : remove ? item.deleteShortcut === true : item.clipboardShortcut === key));
  if (!action) return false;
  event.preventDefault();
  action.onSelect();
  return true;
}

export interface ContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  ariaLabel: string;
  items: MenuItem[];
  header?: React.ReactNode;
  onClose: () => void;
}

/**
 * Shared floating context menu positioned at pointer or keyboard anchor coordinates.
 * Renders above app surfaces using Design System surface, border, radius, and destructive tokens.
 */
export const ContextMenu: React.FC<ContextMenuProps> = ({ open, x, y, ariaLabel, items, header, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);

  const visible = open && items.length > 0;
  const closeRef = useRef(onClose);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useTemporaryOverlay(visible, {
    contains: (path) => menuRef.current !== null && path.includes(menuRef.current),
    dismiss: (reason) => {
      if (reason === 'escape') returnFocusRef.current?.focus({ preventScroll: true });
      onClose();
    }
  });

  useEffect(() => {
    if (!visible) return;
    const onScrollOrResize = (event: Event) => {
      if (!menuRef.current || !event.composedPath().includes(menuRef.current)) closeRef.current();
    };
    // Only a person's own scrolling closes the menu. Content that moves by itself, such as a new message, does not.
    const scrolling = { capture: true, passive: true };
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('wheel', onScrollOrResize, scrolling);
    window.addEventListener('touchmove', onScrollOrResize, scrolling);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('wheel', onScrollOrResize, scrolling);
      window.removeEventListener('touchmove', onScrollOrResize, scrolling);
    };
  }, [visible]);

  useLayoutEffect(() => {
    if (!visible) return;
    const active = document.activeElement;
    returnFocusRef.current = active instanceof HTMLElement ? active : null;
    return () => { returnFocusRef.current = null; };
  }, [visible]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!visible || !menu) return;
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
    if (!menu.contains(document.activeElement)) {
      const firstItem = menu.querySelector<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)');
      (firstItem ?? menu).focus({ preventScroll: true });
    }
  }, [visible, x, y, items]);

  if (!visible) return null;

  const onMenuKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      returnFocusRef.current?.focus({ preventScroll: true });
      onClose();
      return;
    }
    moveMenuFocus(event);
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      className="cw-context-menu"
      tabIndex={-1}
      onKeyDown={onMenuKey}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        position: 'fixed',
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: 'calc(100dvh - 16px)',
        minWidth: 'min(176px, calc(100vw - 16px))',
        overflow: 'auto',
        padding: '4px',
        background: 'var(--cw-bg-surface)',
        border: '1px solid var(--cw-border-hairline)',
        borderRadius: 'var(--cw-radius-md)',
        boxShadow: 'var(--cw-shadow-popover)',
        zIndex: 'var(--cw-z-popover)' as unknown as number
      }}
    >
      {header}
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          data-testid={item.testId}
          className={item.danger ? 'cw-menu-item cw-menu-item--danger' : 'cw-menu-item'}
          disabled={item.disabled}
          onClick={() => {
            onClose();
            item.onSelect();
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--cw-space-2)',
            width: '100%',
            textAlign: 'left',
            padding: '7px 10px',
            border: 'none',
            borderRadius: 'var(--cw-radius-sm)',
            background: 'transparent',
            color: item.danger ? 'var(--cw-danger, #A92E43)' : 'var(--cw-text-primary)',
            font: 'inherit',
            fontSize: '13px',
            cursor: item.disabled ? 'not-allowed' : 'pointer',
            opacity: item.disabled ? 0.5 : 1
          }}
        >
          {item.icon ? <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>{item.icon}</span> : null}
          <span>{item.label}</span>
          {(item.id === 'rename' || item.clipboardShortcut || item.deleteShortcut) && !item.disabled ? (
            <kbd aria-hidden="true" style={{ marginInlineStart: 'auto', color: 'var(--cw-text-secondary)', font: 'inherit' }}>
              {item.id === 'rename' ? 'F2' : item.deleteShortcut ? 'Delete' : `${/Mac/.test(navigator.platform) ? 'Cmd' : 'Ctrl'}+${item.clipboardShortcut}`}
            </kbd>
          ) : null}
        </button>
      ))}
    </div>
  );
};

export interface DialogProps {
  open: boolean;
  title: string;
  description?: string;
  dismissOnOutsidePointer?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

const blockingDialogs: HTMLElement[] = [];
let previousBodyOverflow = '';

const FOCUSABLE =
  'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export const Dialog: React.FC<DialogProps> = ({ open, title, description, dismissOnOutsidePointer = false, onClose, children }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const outsideDismissed = useRef(false);
  useTemporaryOverlay(open && dismissOnOutsidePointer, {
    contains: (eventPath) => Boolean(panelRef.current && eventPath.includes(panelRef.current)),
    dismiss: (reason) => {
      outsideDismissed.current = reason === 'outside';
      onCloseRef.current();
    }
  });

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    outsideDismissed.current = false;
    if (dismissOnOutsidePointer) {
      panel.focus({ preventScroll: true });
      return () => {
        if (!outsideDismissed.current && previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
      };
    }
    if (!blockingDialogs.length) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    blockingDialogs.push(panel);
    const focusables = () => Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
    const first = focusables();
    (first.find((el) => el.matches('input, textarea, select')) ?? first[0] ?? panelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || blockingDialogs.at(-1) !== panel) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const firstEl = items[0]!;
      const lastEl = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      } else if (!panelRef.current?.contains(document.activeElement)) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const wasTop = blockingDialogs.at(-1) === panel;
      const index = blockingDialogs.indexOf(panel);
      if (index >= 0) blockingDialogs.splice(index, 1);
      if (blockingDialogs.length === 0) document.body.style.overflow = previousBodyOverflow;
      if (wasTop && previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, [open, dismissOnOutsidePointer]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal={dismissOnOutsidePointer ? undefined : true}
      aria-labelledby={titleId}
      style={{
        position: 'fixed',
        inset: 0,
        background: dismissOnOutsidePointer ? 'transparent' : 'rgba(24, 33, 55, 0.45)',
        pointerEvents: dismissOnOutsidePointer ? 'none' : 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--cw-space-4)',
        zIndex: 1000
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        style={{
          width: '100%',
          maxWidth: '480px',
          maxHeight: 'calc(100dvh - 2 * var(--cw-space-4))',
          overflow: 'auto',
          pointerEvents: 'auto',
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
          <h2 id={titleId} style={{ margin: 0, fontSize: '17px', fontWeight: 600 }}>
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
          <Input
            id="cw-confirm-typed"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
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
