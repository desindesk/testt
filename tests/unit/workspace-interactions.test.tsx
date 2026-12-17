// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentShortcutKey, useAccountWorkspaceShortcuts, useWorkspaceShortcut } from '../../packages/ui/src/components/workspaceShortcuts';
import { useTemporaryOverlay } from '../../packages/ui/src/components/useTemporaryOverlay';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('workspace shortcuts', () => {
  it('honours scope, editing, composition, conflicts and account preferences', () => {
    const run = vi.fn();
    function Workspace({ account, enabled }: { account: string; enabled: boolean }) {
      const preference = useAccountWorkspaceShortcuts(account, false);
      useWorkspaceShortcut('createTask', enabled, run);
      return (
        <div>
          <input aria-label="Editing" />
          <output>{currentShortcutKey('createTask') ?? 'off'}</output>
          <button onClick={() => preference.assign('createTask', 'M')}>Conflict</button>
          <button onClick={() => preference.assign('createTask', 'X')}>Reassign</button>
          <button onClick={() => preference.assign('createTask', null)}>Disable</button>
          <button onClick={preference.reset}>Reset</button>
        </div>
      );
    }

    const key = (value: string, target: EventTarget = window, options: KeyboardEventInit = {}) =>
      fireEvent.keyDown(target as Window, { key: value, code: `Key${value}`, altKey: true, shiftKey: true, ...options });
    const view = render(<Workspace account="a" enabled />);
    key('T', screen.getByRole('textbox'));
    key('T', window, { isComposing: true });
    key('T', window, { repeat: true });
    expect(run).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Conflict'));
    expect(screen.getByRole('status').textContent).toBe('T');
    key('T');
    expect(run).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Reassign'));
    key('T');
    key('X');
    expect(run).toHaveBeenCalledTimes(2);
    view.rerender(<Workspace account="b" enabled />);
    expect(screen.getByRole('status').textContent).toBe('T');
    view.rerender(<Workspace account="a" enabled />);
    expect(screen.getByRole('status').textContent).toBe('X');
    fireEvent.click(screen.getByText('Disable'));
    key('X');
    expect(run).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByText('Reset'));
    view.rerender(<Workspace account="a" enabled={false} />);
    key('T');
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe('temporary overlay dismissal', () => {
  it('passes an ordinary outside click through and consumes an outside destructive click', () => {
    const ordinary = vi.fn();
    const destructive = vi.fn();
    function Workspace() {
      const [open, setOpen] = React.useState(true);
      const menu = React.useRef<HTMLDivElement>(null);
      useTemporaryOverlay(open, {
        contains: (path) => menu.current !== null && path.includes(menu.current),
        dismiss: () => setOpen(false)
      });
      return (
        <div>
          {open ? <div ref={menu} role="menu">Menu</div> : null}
          <button onClick={() => { ordinary(); setOpen(true); }}>Ordinary</button>
          <button data-destructive="true" onClick={destructive}>Delete</button>
        </div>
      );
    }
    render(<Workspace />);
    fireEvent.pointerDown(screen.getByText('Ordinary'));
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByText('Ordinary'));
    expect(ordinary).toHaveBeenCalledOnce();
    fireEvent.pointerDown(screen.getByText('Delete'));
    fireEvent.click(screen.getByText('Delete'));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(destructive).not.toHaveBeenCalled();
  });
});
