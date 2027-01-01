// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextMenu, DesignSystemProvider, isEditableContextTarget } from '@cwos/ui';

describe('Universal Context Menu System', () => {
  afterEach(() => {
    cleanup();
  });

  it('assigns distinct action-specific icons even when action ids share a module prefix', () => {
    const { container } = render(
      <DesignSystemProvider appearance="light">
        <ContextMenu
          open
          x={100}
          y={100}
          ariaLabel="Boards workspace actions"
          onClose={vi.fn()}
          items={[
            { id: 'boards-ctx-new', group: 'create', label: 'New Board', onSelect: vi.fn() },
            { id: 'boards-ctx-templates', group: 'create', label: 'Templates', onSelect: vi.fn() },
            { id: 'boards-ctx-trash', group: 'manage', label: 'Trash', onSelect: vi.fn() },
            { id: 'boards-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: vi.fn() },
          ]}
        />
      </DesignSystemProvider>
    );

    expect(screen.getByText('New Board')).toBeTruthy();
    expect(screen.getByText('Templates')).toBeTruthy();
    expect(screen.getByText('Trash')).toBeTruthy();
    expect(screen.getByText('Refresh')).toBeTruthy();
    expect(screen.getByText('F5')).toBeTruthy();

    const icons = Array.from(container.querySelectorAll('.ant-menu-item .anticon')).map((el) => el.getAttribute('aria-label'));
    // Every action gets its own distinct Ant Design icon (plus, layout, delete, reload) — never repeated module icons
    expect(new Set(icons).size).toBe(4);
  });

  it('protects native text-editing controls from workspace context menu interception', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const plain = document.createElement('div');

    expect(isEditableContextTarget(input)).toBe(true);
    expect(isEditableContextTarget(textarea)).toBe(true);
    expect(isEditableContextTarget(editable)).toBe(true);
    expect(isEditableContextTarget(plain)).toBe(false);
  });
});
