// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { More, OverflowMenu, PopoverMenu, StorageIcon } from '@cwos/ui';

afterEach(cleanup);

describe('Universal Single-Action & Overflow Menu Rule', () => {
  describe('PopoverMenu (three-dot overflow)', () => {
    it('renders nothing and reserves no space when there are zero actions', () => {
      const { container } = render(
        <PopoverMenu triggerLabel="⋯" ariaLabel="Empty actions" items={[]} />
      );
      expect(container.firstChild).toBeNull();
    });

    it('renders a direct icon button instead of a three-dot menu when there is one action', () => {
      const onSelect = vi.fn();
      render(
        <PopoverMenu
          triggerLabel="⋯"
          triggerTestId="library-more"
          ariaLabel="Library actions"
          items={[{ id: 'manage-sources', label: 'Manage Storage', icon: <StorageIcon size={16} />, onSelect }]}
        />
      );
      const btn = screen.getByRole('button', { name: 'Manage Storage' });
      expect(btn.getAttribute('aria-haspopup')).toBeNull();
      expect(btn.dataset.testid).toBe('library-more');
      fireEvent.click(btn);
      expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it('infers a meaningful icon and applies danger styling for a single destructive action', () => {
      const onSelect = vi.fn();
      render(
        <PopoverMenu
          triggerLabel="⋯"
          ariaLabel="Row actions"
          items={[{ id: 'delete', label: 'Delete item', danger: true, onSelect }]}
        />
      );
      const btn = screen.getByRole('button', { name: 'Delete item' });
      expect(btn.className).toContain('ant-btn-dangerous');
      expect(btn.querySelector('.anticon')).not.toBeNull();
      fireEvent.click(btn);
      expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it('stops click propagation for single-action row buttons and respects disabled state', () => {
      const onRowClick = vi.fn();
      const onSelect = vi.fn();
      const onDisabled = vi.fn();
      render(
        <div onClick={onRowClick}>
          <PopoverMenu
            triggerLabel="⋯"
            inRow
            ariaLabel="Row actions"
            items={[{ id: 'archive', label: 'Archive', onSelect }]}
          />
          <PopoverMenu
            triggerLabel={<More size={16} />}
            ariaLabel="Disabled action"
            items={[{ id: 'remove', label: 'Remove', disabled: true, onSelect: onDisabled }]}
          />
        </div>
      );
      fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onRowClick).not.toHaveBeenCalled();

      const disabledBtn = screen.getByRole('button', { name: 'Remove' });
      expect((disabledBtn as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(disabledBtn);
      expect(onDisabled).not.toHaveBeenCalled();
    });

    it('retains the standard three-dot overflow menu when there are two or more actions', () => {
      const first = vi.fn();
      const second = vi.fn();
      render(
        <PopoverMenu
          triggerLabel="⋯"
          ariaLabel="Multiple actions"
          items={[
            { id: 'one', label: 'Action One', onSelect: first },
            { id: 'two', label: 'Action Two', onSelect: second }
          ]}
        />
      );
      const trigger = screen.getByRole('button', { name: 'Multiple actions' });
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
      fireEvent.click(trigger);
      expect(screen.getByRole('menu')).toBeTruthy();
      fireEvent.click(screen.getByText('Action Two'));
      expect(second).toHaveBeenCalledTimes(1);
      expect(first).not.toHaveBeenCalled();
    });

    it('keeps named dropdowns as dropdowns even with one action', () => {
      render(
        <PopoverMenu
          triggerLabel="+ New"
          ariaLabel="Create item"
          items={[{ id: 'event', label: 'New Event', onSelect: vi.fn() }]}
        />
      );
      const trigger = screen.getByRole('button', { name: 'Create item' });
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    });
  });

  describe('OverflowMenu (Ant Design Dropdown)', () => {
    it('renders nothing for zero actions', () => {
      const { container } = render(<OverflowMenu label="Meeting actions" actions={[]} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders a direct icon button for a single action and red styling when destructive', () => {
      const onDelete = vi.fn();
      render(
        <OverflowMenu
          label="Reminder actions"
          actions={[{ id: 'delete', label: 'Delete reminder', destructive: true, onSelect: onDelete }]}
        />
      );
      const btn = screen.getByRole('button', { name: 'Delete reminder' });
      expect(btn.getAttribute('aria-haspopup')).toBeNull();
      expect(btn.className).toContain('ant-btn-dangerous');
      fireEvent.click(btn);
      expect(onDelete).toHaveBeenCalledTimes(1);
    });

    it('retains the overflow menu trigger when two or more actions are available', () => {
      render(
        <OverflowMenu
          label="Meeting actions"
          actions={[
            { id: 'edit', label: 'Edit', onSelect: vi.fn() },
            { id: 'delete', label: 'Delete', destructive: true, onSelect: vi.fn() }
          ]}
        />
      );
      const trigger = screen.getByRole('button', { name: 'Meeting actions' });
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    });
  });
});
