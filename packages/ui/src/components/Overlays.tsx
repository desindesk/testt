import { anchorPanelEnd, anchorPanelStart } from './anchorPanel';
import { useMenuDismissal, useTemporaryOverlay } from './useTemporaryOverlay';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button as AntButton, Input, Menu as AntMenu, Modal, Tooltip, Typography, type MenuProps } from 'antd';
import { Button } from './Button';
import { ChevronDown, ChevronUp, More } from './Icons';
import { inferActionIcon } from './actionIcon';
import { useLeaveGuard } from './SidePanel';

export interface MenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  clipboardShortcut?: 'C' | 'X' | 'V';
  /** Shown beside the label. The key itself is handled where the item is. */
  hint?: string;
  /** What it does, under the label. For words that people mix up. */
  note?: string;
  /** Used seldom, so it waits behind More… at the end of the menu. Its key works all the same. */
  seldom?: boolean;
  /** A line separates items of different groups. */
  group?: string;
  /** A title above the first item of its group. */
  heading?: string;
  /** The Delete key runs this item. Use it only for a removal that is safe or that asks before acting. */
  deleteShortcut?: boolean;
  testId?: string;
  /** The page that is open now. */
  current?: boolean;
  onSelect: () => void;
}

const ITEM_SELECTOR = 'li[role="menuitem"]:not([aria-disabled="true"])';
/** Every focusable entry of a menu surface, Ant Design items and inline controls (reactions, Theme) alike. */
const ENTRY_SELECTOR =
  '[role="menuitem"]:not([aria-disabled="true"]):not(:disabled), [role="menuitemradio"]:not([aria-disabled="true"]):not(:disabled)';

/** Arrow, Home and End move through every entry of the menu surface in reading order. */
function moveMenuFocus(event: React.KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const entries = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(ENTRY_SELECTOR));
  if (entries.length === 0) return;
  event.preventDefault();
  event.stopPropagation();
  const current = entries.findIndex((entry) => entry === document.activeElement || entry.contains(document.activeElement));
  const last = entries.length - 1;
  let next = 0;
  if (event.key === 'End') next = last;
  if (event.key === 'ArrowDown') next = (current + 1) % entries.length;
  if (event.key === 'ArrowUp') next = current <= 0 ? last : current - 1;
  entries[next]?.focus();
}

function shortcutHint(item: MenuItem): string | null {
  if (item.disabled) return null;
  if (item.id === 'rename') return 'F2';
  if (item.deleteShortcut) return 'Del';
  if (item.clipboardShortcut) return `${/Mac/.test(navigator.platform) ? 'Cmd' : 'Ctrl'}+${item.clipboardShortcut}`;
  return item.hint ?? null;
}

/** Converts shared menu items to official Ant Design Menu items (danger, disabled, icon and shortcut extra). */
function toAntItems(items: MenuItem[], inlineAfter?: { id: string; content: React.ReactNode }): MenuProps['items'] {
  const result: NonNullable<MenuProps['items']> = [];
  let group: string | undefined;
  for (const item of items) {
    const hint = shortcutHint(item);
    if (result.length && item.group !== group) result.push({ type: 'divider', key: `before-${item.id}` });
    group = item.group;
    if (item.heading) result.push({ type: 'group', key: `heading-${item.id}`, label: item.heading });
    result.push({
      key: item.id,
      label: item.note ? <span className="cw-menu-noted">{item.label}<small>{item.note}</small></span> : item.label,
      icon: item.icon ?? inferActionIcon(item, 15),
      danger: item.danger,
      disabled: item.disabled,
      extra: hint ? <kbd aria-hidden="true" className="cw-menu-kbd">{hint}</kbd> : undefined,
      ...(item.testId ? { 'data-testid': item.testId } : {}),
      ...(item.current ? { 'aria-current': 'page', className: 'cw-menu-current' } : {})
    } as NonNullable<MenuProps['items']>[number]);
    if (inlineAfter?.id === item.id) {
      result.push({ type: 'group', key: `${item.id}-inline`, label: inlineAfter.content });
    }
  }
  return result;
}

export const MORE_ITEMS = 'more-items';
const LESS_ITEMS = 'less-items';

/**
 * Returns true when a right-click target is inside a text-editing control
 * (input, textarea, contenteditable) or an active text selection, so native
 * Cut/Copy/Paste/Select All menus are never hijacked by workspace menus.
 */
export function isEditableContextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]')) return true;
  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return true;
  return false;
}

/** Triggers the existing global header Refresh button so right-click Refresh reuses the one universal refresh handler. */
export function triggerUniversalRefresh(fallback?: () => void): void {
  if (typeof document !== 'undefined') {
    const btn = document.querySelector<HTMLButtonElement>('button[data-testid="page-refresh"]');
    if (btn && !btn.disabled) {
      btn.click();
      return;
    }
  }
  fallback?.();
}

function isPermanentDeleteItem(item: MenuItem): boolean {
  if (item.id === 'delete-storage' || item.id === 'permanent-delete' || item.id === 'permanently-delete') return true;
  return /permanently delete|delete from storage/i.test(item.label);
}

/**
 * Canonical top quick-action toolbar order:
 * Pin -> Share -> Rename -> Remove -> Cut -> Copy
 * Permanently Delete is NEVER placed in the top toolbar.
 */
function quickActionSpec(item: MenuItem): { order: number; label: string; danger?: boolean } | null {
  if (isPermanentDeleteItem(item)) return null;
  if (item.id === 'pin-toggle' || item.id === 'pin') return { order: 1, label: item.label === 'Unpin' ? 'Unpin' : 'Pin' };
  if (item.id === 'copy-link' || item.id === 'share') return { order: 2, label: 'Share' };
  if (item.id === 'rename') return { order: 3, label: 'Rename' };
  if (
    item.id === 'remove-ref' ||
    item.id === 'remove' ||
    item.id === 'remove-from-section' ||
    item.id === 'remove-from-board' ||
    item.id === 'disconnect-folder' ||
    item.deleteShortcut
  ) {
    return { order: 4, label: 'Remove', danger: true };
  }
  if (item.clipboardShortcut === 'X' || item.id === 'cut') return { order: 5, label: 'Cut' };
  if (item.clipboardShortcut === 'C' || item.id === 'copy') return { order: 6, label: 'Copy' };
  return null;
}

/** The official Ant Design Menu used inside every shared menu surface, with the universal quick-action toolbar and expandable More / Show less section. */
const SharedMenu: React.FC<{
  ariaLabel?: string;
  /** `group` when the menu sits inside a larger role="menu" surface that also holds other entries. */
  role?: 'menu' | 'group';
  items: MenuItem[];
  inlineAfter?: { id: string; content: React.ReactNode };
  onChoose: (item: MenuItem) => void;
  /** The menu grew, so it may need another place on the screen. */
  onGrow?: () => void;
}> = ({ ariaLabel, role = 'menu', items, inlineAfter, onChoose, onGrow }) => {
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const quickItems = items
    .map((item) => ({ item, spec: quickActionSpec(item) }))
    .filter((entry): entry is { item: MenuItem; spec: NonNullable<ReturnType<typeof quickActionSpec>> } => entry.spec !== null)
    .sort((a, b) => a.spec.order - b.spec.order);

  const useQuickBar = quickItems.length >= 2;
  const quickIds = new Set(useQuickBar ? quickItems.map((e) => e.item.id) : []);
  const listItems = useQuickBar ? items.filter((item) => !quickIds.has(item.id)) : items;

  const permanentDeletes = listItems
    .filter(isPermanentDeleteItem)
    .map((item) => ({ ...item, group: '__permanent_delete__', danger: true, seldom: true }));
  const regularListItems = listItems.filter((item) => !isPermanentDeleteItem(item));

  const often = regularListItems.filter((item) => !item.seldom);
  const secondary = [...regularListItems.filter((item) => item.seldom), ...permanentDeletes];
  const hasMore = secondary.length > 0;
  const folded = !all && hasMore;

  useLayoutEffect(() => {
    onGrow?.();
    if (all) {
      box.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR)[often.length]?.focus({ preventScroll: true });
    }
  }, [all]);

  const renderedItems: MenuItem[] = folded
    ? [...often, { id: MORE_ITEMS, group: MORE_ITEMS, label: 'More…', icon: <ChevronDown size={14} />, onSelect: () => undefined }]
    : hasMore
      ? [
          ...often,
          ...regularListItems.filter((item) => item.seldom),
          { id: LESS_ITEMS, group: LESS_ITEMS, label: 'Show less', icon: <ChevronUp size={14} />, onSelect: () => undefined },
          ...permanentDeletes
        ]
      : listItems;

  return (
    <div ref={box}>
      {useQuickBar ? (
        <div className="cw-menu-quick-bar" role="group" aria-label="Quick actions" data-testid="context-quick-bar">
          {quickItems.map(({ item, spec }) => {
            const hint = shortcutHint(item);
            const isDanger = Boolean(item.danger || spec.danger);
            return (
              <Tooltip key={item.id} title={hint ? `${item.label} (${hint})` : item.label}>
                <button
                  type="button"
                  role="menuitem"
                  className={`cw-menu-quick-btn${isDanger ? ' cw-menu-quick-btn--danger' : ''}`}
                  disabled={item.disabled}
                  data-testid={item.testId ?? `quick-action-${item.id}`}
                  onClick={() => { if (!item.disabled) onChoose(item); }}
                >
                  <span className="cw-menu-quick-icon" aria-hidden="true">{item.icon ?? inferActionIcon({ ...item, danger: isDanger }, 16)}</span>
                  <span className="cw-menu-quick-label">{spec.label}</span>
                </button>
              </Tooltip>
            );
          })}
        </div>
      ) : null}
      <AntMenu
        role={role}
        aria-label={ariaLabel}
        mode="vertical"
        selectable={false}
        className="cw-shared-menu"
        style={{ borderInlineEnd: 0, background: 'transparent' }}
        items={toAntItems(renderedItems, inlineAfter)}
        onClick={({ key }) => {
          if (key === MORE_ITEMS) { setAll(true); return; }
          if (key === LESS_ITEMS) { setAll(false); return; }
          const item = listItems.find((candidate) => candidate.id === key);
          if (item && !item.disabled) onChoose(item);
        }}
      />
    </div>
  );
};

export const PopoverMenu: React.FC<{
  triggerLabel: React.ReactNode | ((open: boolean) => React.ReactNode);
  triggerClassName?: string;
  triggerTitle?: string;
  triggerVariant?: 'primary' | 'secondary' | 'ghost';
  triggerTestId?: string;
  /** The open page is one of the items. */
  triggerCurrent?: boolean;
  disabled?: boolean;
  /** The trigger sits inside a list row, so it is 24 px high. */
  inRow?: boolean;
  align?: 'start' | 'end';
  menuWidth?: number;
  inlineAfter?: { id: string; content: React.ReactNode };
  ariaLabel: string;
  /** Above the entries. A function when something in it closes the menu. */
  header?: React.ReactNode | ((close: () => void) => React.ReactNode);
  panelClassName?: string;
  items: MenuItem[];
}> = ({ triggerLabel, triggerClassName, triggerTitle, triggerVariant = 'ghost', triggerTestId, triggerCurrent, disabled, inRow, align = 'end', menuWidth = 240, panelClassName, inlineAfter, ariaLabel, header, items }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useMenuDismissal(open, () => setOpen(false));
  const menuRef = useRef<HTMLDivElement>(null);

  const isOverflowTrigger =
    !header &&
    !inlineAfter &&
    (triggerLabel === '⋯' || (React.isValidElement(triggerLabel) && triggerLabel.type === More));

  useLayoutEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>(ITEM_SELECTOR)?.focus({ preventScroll: true });
  }, [open]);

  // Universal Single-Action & Overflow Menu Rule:
  // - 0 actions: render nothing and reserve no space.
  // - 1 action: render a direct icon button with tooltip instead of a three-dot menu.
  // - 2+ actions: render the standard three-dot overflow menu.
  if (isOverflowTrigger) {
    if (items.length === 0) return null;
    if (items.length === 1) {
      const only = items[0]!;
      const iconSize = inRow ? 14 : 16;
      const actionIcon = only.icon ?? inferActionIcon(only, iconSize);
      const tooltipText = only.note ? `${only.label} — ${only.note}` : only.label;
      return (
        <Tooltip title={tooltipText}>
          <AntButton
            type="text"
            danger={Boolean(only.danger)}
            disabled={Boolean(disabled || only.disabled)}
            size={inRow ? 'small' : 'middle'}
            className={`cw-icon-button${triggerClassName ? ` ${triggerClassName}` : ''}`}
            data-testid={only.testId ?? triggerTestId}
            aria-label={only.label}
            aria-current={only.current || triggerCurrent ? 'page' : undefined}
            icon={actionIcon}
            onClick={(event) => {
              if (inRow) event.stopPropagation();
              if (!disabled && !only.disabled) only.onSelect();
            }}
          />
        </Tooltip>
      );
    }
  }

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', display: 'inline-block' }}
      // A choice in the menu of a row must not also open the row.
      onClick={inRow ? (event) => event.stopPropagation() : undefined}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Button
        className={triggerClassName}
        variant={triggerVariant}
        disabled={disabled}
        data-testid={triggerTestId}
        size={inRow ? 'row' : 'md'}
        aria-label={ariaLabel}
        title={triggerTitle ?? (triggerLabel === '⋯' ? 'More actions' : undefined)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-current={triggerCurrent ? 'page' : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        {typeof triggerLabel === 'function' ? triggerLabel(open) : triggerLabel === '⋯' ? <More size={16} />
          : typeof triggerLabel === 'string' ? <>{triggerLabel} <ChevronDown size={11} /></> : triggerLabel}
      </Button>
      {open ? (
        <div ref={align === 'start' ? anchorPanelStart : anchorPanelEnd} className={`cw-menu-panel${panelClassName ? ` ${panelClassName}` : ''}`} style={{ position: 'absolute', width: menuWidth }}>
          {header ? <div className="cw-menu-panel-header">{typeof header === 'function' ? header(() => setOpen(false)) : header}</div> : null}
          <div ref={menuRef} onKeyDownCapture={moveMenuFocus}>
            <SharedMenu
              ariaLabel={ariaLabel}
              items={items}
              inlineAfter={inlineAfter}
              onChoose={(item) => {
                setOpen(false);
                item.onSelect();
              }}
            />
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

  const place = (menu: HTMLElement) => {
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
  };
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!visible || !menu) return;
    place(menu);
    if (!menu.contains(document.activeElement)) {
      menu.focus({ preventScroll: true });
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
      className="cw-context-menu cw-menu-panel"
      tabIndex={-1}
      // With a header (such as quick reactions) the whole surface is the menu and the item list is a group in it.
      role={header ? 'menu' : undefined}
      aria-label={header ? ariaLabel : undefined}
      onKeyDownCapture={onMenuKey}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        position: 'fixed',
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: 'calc(100dvh - 16px)',
        minWidth: 'min(200px, calc(100vw - 16px))',
        overflow: 'auto'
      }}
    >
      {header}
      <SharedMenu
        onGrow={() => { if (menuRef.current) place(menuRef.current); }}
        role={header ? 'group' : 'menu'}
        ariaLabel={header ? undefined : ariaLabel}
        items={items}
        onChoose={(item) => {
          onClose();
          item.onSelect();
        }}
      />
    </div>
  );
};

export interface DialogProps {
  open: boolean;
  title: string;
  description?: string;
  dismissOnOutsidePointer?: boolean;
  /** 480 for text. 720 for choosing among pictures or many records. */
  width?: 480 | 720;
  onClose: () => void;
  children: React.ReactNode;
}

const FIRST_FIELD = 'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled])';

/**
 * Official Ant Design Modal. Blocking dialogs keep antd's mask, focus trap and Escape handling and are not closed by
 * an outside click, so typed input survives. `dismissOnOutsidePointer` gives a modeless panel without a mask that an
 * outside pointer press or Escape closes.
 */
export const Dialog: React.FC<DialogProps> = ({ open, title, description, dismissOnOutsidePointer = false, width = 480, onClose, children }) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // The page behind cannot be used, so only the browser's Back button can lose what was typed. A search is no loss.
  const [typed, setTyped] = useState(false);
  useEffect(() => { if (!open) setTyped(false); }, [open]);
  const { question } = useLeaveGuard(open && typed);

  useTemporaryOverlay(open && dismissOnOutsidePointer, {
    contains: (eventPath) => Boolean(panelRef.current && eventPath.includes(panelRef.current)),
    dismiss: () => onCloseRef.current()
  });

  return (
    <Modal
      open={open}
      title={title}
      footer={null}
      width={width}
      centered
      destroyOnHidden
      mask={dismissOnOutsidePointer ? false : { closable: false }}
      keyboard={!dismissOnOutsidePointer}
      onCancel={() => onCloseRef.current()}
      wrapClassName={dismissOnOutsidePointer ? 'cw-modeless-dialog' : undefined}
      modalRender={(node) => <div ref={panelRef}>{node}</div>}
      afterOpenChange={(visible) => {
        // Start in the first field, as before, unless the person has already moved into one.
        const panel = panelRef.current;
        const active = document.activeElement;
        if (!visible || !panel || (active && panel.contains(active) && active.matches(FIRST_FIELD))) return;
        panel.querySelector<HTMLElement>(FIRST_FIELD)?.focus({ preventScroll: true });
      }}
    >
      <div data-unsaved style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
        onInput={({ target }) => { if (target instanceof HTMLElement && !/^search/i.test(target.getAttribute('aria-label') ?? '') && target.getAttribute('role') !== 'combobox') setTyped(true); }}>
        {question}
        {description ? (
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
            {description}
          </Typography.Paragraph>
        ) : null}
        {children}
      </div>
    </Modal>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  consequence: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  requiredTypedMatch?: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}> = ({ open, title, consequence, confirmLabel, destructive, loading = false, requiredTypedMatch, onCancel, onConfirm }) => {
  const [typed, setTyped] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busy = submitting || loading;
  const canConfirm = !busy && (!requiredTypedMatch || typed.trim() === requiredTypedMatch.trim());
  const buttonLabel = destructive ? 'Confirm' : (confirmLabel ?? 'Confirm');

  useEffect(() => {
    if (open) {
      const active = document.activeElement;
      previousFocusRef.current = active instanceof HTMLElement ? active : null;
    } else {
      setTyped('');
      setSubmitting(false);
      submittingRef.current = false;
    }
  }, [open]);

  const handleCancel = () => {
    if (busy) return;
    const returnTo = previousFocusRef.current;
    onCancel();
    if (returnTo && returnTo.isConnected) {
      window.setTimeout(() => returnTo.focus({ preventScroll: true }), 0);
    }
  };

  const handleConfirm = () => {
    if (!canConfirm || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    Promise.resolve(onConfirm()).finally(() => {
      submittingRef.current = false;
      setSubmitting(false);
    });
  };

  return (
    <Dialog open={open} title={title} description={consequence} onClose={handleCancel}>
      {requiredTypedMatch ? (
        <div>
          <label htmlFor="cw-confirm-typed" style={{ display: 'block', fontSize: '13px', marginBottom: '6px' }}>
            Type <strong>{requiredTypedMatch}</strong> to confirm:
          </label>
          <Input
            id="cw-confirm-typed"
            value={typed}
            disabled={busy}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
        <Button variant="secondary" disabled={busy} data-testid="confirm-dialog-cancel" onClick={handleCancel}>
          Cancel
        </Button>
        <Button variant={destructive ? 'danger' : 'primary'} loading={busy} disabled={!canConfirm} data-testid="confirm-dialog-confirm" onClick={handleConfirm}>
          {buttonLabel}
        </Button>
      </div>
    </Dialog>
  );
};
