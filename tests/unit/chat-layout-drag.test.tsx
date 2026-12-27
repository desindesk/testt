// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chatDeliveryState, chatDirectKey, chatExcerpt, isChatEmoji, mergeChatMessages, resolvePanelLayout,
  type ChatMessage, type PanelLayout
} from '@cwos/domain';
import { invokeWorkspaceShortcut, CustomPanels, LayoutContext, MessageText, fileDropEffect, useItemDrag, type DraggableFile } from '@cwos/ui';

afterEach(cleanup);

/** The menu beside the name of a Project does this. The panels have no button for it. */
const customise = () => act(() => { expect(screen.queryByRole('button', { name: /Customise|Done/ })).toBeNull(); expect(invokeWorkspaceShortcut('customiseLayout')).toBe(true); });

describe('chat rules', () => {
  const person = (deliveredSeq: number, readSeq: number | null) => ({ deliveredSeq, readSeq });
  it('claims delivery and reading only when everyone has confirmed', () => {
    expect(chatDeliveryState(5, [])).toBe('sent');
    expect(chatDeliveryState(5, [person(4, 4)])).toBe('sent');
    expect(chatDeliveryState(5, [person(5, 4), person(4, 4)])).toBe('sent');
    expect(chatDeliveryState(5, [person(5, 4), person(6, 6)])).toBe('delivered');
    expect(chatDeliveryState(5, [person(5, null), person(6, 6)])).toBe('delivered');
    expect(chatDeliveryState(5, [person(5, 5), person(6, 6)])).toBe('read');
  });
  it('keeps the newest copy of a message and stable order', () => {
    const m = (id: string, seq: number, changeSeq: number, body = '') => ({ id, seq, changeSeq, body }) as ChatMessage;
    const merged = mergeChatMessages([m('a', 1, 5, 'edited'), m('c', 3, 3)], [m('a', 1, 1, 'old'), m('b', 2, 2)]);
    expect(merged.map((x) => [x.id, x.body])).toEqual([['a', 'edited'], ['b', ''], ['c', '']]);
  });
  it('accepts one emoji and nothing else', () => {
    for (const ok of ['👍', '👍🏽', '❤️', '🇮🇳', '👩‍💻']) expect(isChatEmoji(ok), ok).toBe(true);
    for (const bad of ['', 'a', '👍👍', '<b>', '1']) expect(isChatEmoji(bad), bad).toBe(false);
    expect(chatDirectKey('b', 'a')).toBe(chatDirectKey('a', 'b'));
    expect(chatExcerpt('', 2)).toBe('2 attachments');
  });
  it('renders message text as text, with safe links and mentions', () => {
    const { container } = render(<MessageText body={'<img src=x onerror=alert(1)> @Ana Li see https://a.test/x javascript:alert(1)'} mentionNames={['Ana Li']} externalLinks onOpenLink={() => false} />);
    expect(container.querySelector('img')).toBeNull();
    expect([...container.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.rel])).toEqual([['https://a.test/x', 'noopener noreferrer nofollow']]);
    expect(container.querySelector('.cw-chat-mention')?.textContent).toBe('@Ana Li');
  });
});

describe('layouts', () => {
  const panels = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', required: true }, { id: 'c', label: 'C', defaultHalf: true }];
  it('survives panels being added or removed and never hides a required one', () => {
    const saved: PanelLayout = { order: ['b', 'gone', 'a'], hidden: ['b', 'a'], collapsed: ['gone'], half: [] };
    expect(resolvePanelLayout(panels, saved)).toEqual({ order: ['b', 'a', 'c'], hidden: ['a'], collapsed: [], half: ['c'] });
  });
  it('moves with the keyboard, hides, and restores the default', () => {
    const save = vi.fn();
    const view = (layouts: Record<string, PanelLayout>) => (
      <LayoutContext.Provider value={{ layouts, save }}><CustomPanels layoutKey="k" panels={panels.map((p) => ({ ...p, content: <div>{p.label} body</div> }))} /></LayoutContext.Provider>
    );
    const { rerender } = render(view({}));
    expect(screen.queryByRole('button', { name: 'Move A' })).toBeNull();
    customise();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Move A' }), { key: 'ArrowDown' });
    expect(save).toHaveBeenLastCalledWith('k', expect.objectContaining({ order: ['b', 'a', 'c'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide A' }));
    expect(save).toHaveBeenLastCalledWith('k', expect.objectContaining({ hidden: ['a'] }));
    expect(screen.queryByRole('button', { name: 'Hide B' })).toBeNull();
    rerender(view({ k: { order: ['a', 'b', 'c'], hidden: ['a'], collapsed: [], half: [] } }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset layout' }));
    expect(save).toHaveBeenLastCalledWith('k', null);
  });
});

describe('dragging files', () => {
  const entry = (inclusionId: string, relativePath: string, isDirectory = false, connectionId = 'c1'): DraggableFile => ({
    inclusionId, connectionId, displayName: inclusionId, relativePath, isDirectory, parentRelativePath: relativePath.split('/').slice(0, -1).join('/')
  });
  const drawings = entry('d', 'Drawings', true);
  it('refuses drops that would do nothing or put a folder inside itself', () => {
    const plan = entry('p', 'Drawings/plan.dwg');
    expect(fileDropEffect([plan], drawings, false)).toBeNull();
    expect(fileDropEffect([plan], drawings, true)).toBe('copy');
    expect(fileDropEffect([drawings], drawings, false)).toBeNull();
    expect(fileDropEffect([drawings], entry('s', 'Drawings/Old', true), false)).toBeNull();
    expect(fileDropEffect([entry('x', 'x.pdf')], drawings, false)).toBe('move');
    expect(fileDropEffect([entry('x', 'x.pdf')], plan, false)).toBeNull();
  });
  it('does nothing until an allowed drop, and nothing on a refused one', () => {
    const dropped = vi.fn();
    const Case = () => {
      const drag = useItemDrag<string>();
      return (<><div data-testid="item" {...drag.source(true, () => ['one'])} />
        <div data-testid="yes" {...drag.target('yes', () => 'move', dropped)} /><div data-testid="no" {...drag.target('no', () => null, dropped)} /></>);
    };
    render(<Case />);
    const dataTransfer = { setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: '', dropEffect: '' };
    const step = (id: string, type: 'dragStart' | 'dragOver' | 'drop') => fireEvent[type](screen.getByTestId(id), { dataTransfer });
    step('yes', 'drop');
    step('item', 'dragStart');
    step('no', 'dragOver');
    expect(screen.getByTestId('no').dataset.drop).toBe('invalid');
    step('no', 'drop');
    expect(dropped).not.toHaveBeenCalled();
    step('item', 'dragStart');
    step('yes', 'dragOver');
    expect(screen.getByTestId('yes').dataset.drop).toBe('valid');
    step('yes', 'drop');
    expect(dropped).toHaveBeenCalledExactlyOnceWith(['one'], 'move');
  });
});
