/**
 * Quiet `⋯` secondary-action menu (UX §20.2–20.3) powered by Ant Design Dropdown.
 * Independently operable from the row's open action; focuses first menuitem on open,
 * supports ArrowDown to open from trigger, and restores trigger focus on Escape/close.
 */
import { useEffect, useRef, useState } from 'react';
import { Button, Dropdown, type MenuProps } from 'antd';
import { More } from './Icons.js';

export interface MenuAction {
  id: string;
  label: string;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export function OverflowMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (wasOpen.current && !open) {
      triggerRef.current?.focus();
    }
    wasOpen.current = open;
    if (!open) return;
    const focusFirst = () => {
      const first = document.querySelector<HTMLElement>(
        '.ant-dropdown:not(.ant-dropdown-hidden) [role="menuitem"]:not([aria-disabled="true"])',
      );
      first?.focus();
    };
    focusFirst();
    queueMicrotask(focusFirst);
    const id = setTimeout(focusFirst, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'Enter') {
        const active = document.activeElement as HTMLElement | null;
        if (active?.getAttribute('role') === 'menuitem' && active.getAttribute('aria-disabled') !== 'true') {
          e.preventDefault();
          e.stopPropagation();
          active.click();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(id);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const items: MenuProps['items'] = actions.map((a) => ({
    key: a.id,
    label: a.label,
    danger: a.destructive,
    disabled: a.disabled,
    onClick: (info) => {
      info.domEvent.stopPropagation();
      setOpen(false);
      a.onSelect();
    },
  }));

  const trigger = (
    <Button
      ref={triggerRef}
      type="text"
      size="small"
      className="cw-icon-button cw-overflow"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      icon={<More />}
      onClick={(e) => {
        e.stopPropagation();
        setOpen((o) => !o);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setOpen(true);
        }
      }}
    />
  );

  return (
    <div className="cw-menu" onClick={(e) => e.stopPropagation()}>
      {open ? (
        <Dropdown
          open
          destroyOnHidden
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) triggerRef.current?.focus();
          }}
          menu={{ items }}
          trigger={['click']}
          placement="bottomRight"
        >
          {trigger}
        </Dropdown>
      ) : (
        trigger
      )}
    </div>
  );
}
