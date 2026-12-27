// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { panelSpan, resolvePanelLayout, snapPanelHeight, snapPanelSpan, type PanelLayout } from '@cwos/domain';
import { PanelLayoutSchema } from '@cwos/api-contracts';
import { invokeWorkspaceShortcut, CustomPanels, LayoutContext, useTabOrder } from '@cwos/ui';

afterEach(cleanup);

const panels = [{ id: 'about', label: 'About' }, { id: 'notes', label: 'Notes', defaultHalf: true }];
const base: PanelLayout = { order: ['about', 'notes'], hidden: [], collapsed: [], half: ['notes'] };

/** The menu beside the name of a Project does this. The panels have no button for it. */
const customise = () => act(() => { expect(screen.queryByRole('button', { name: /Customise|Done/ })).toBeNull(); expect(invokeWorkspaceShortcut('customiseLayout')).toBe(true); });

describe('panel sizes', () => {
  it('snaps widths to a third, half, two thirds or full, and heights to 20px within limits', () => {
    expect([1, 4.9, 5.1, 7.2, 9.9, 11].map(snapPanelSpan)).toEqual([4, 4, 6, 8, 8, 12]);
    expect([0, 119, 131, 251, 5000].map(snapPanelHeight)).toEqual([120, 120, 140, 260, 1600]);
  });

  it('keeps older half-width layouts and lets an explicit width win', () => {
    expect(panelSpan(base, 'notes')).toBe(6);
    expect(panelSpan(base, 'about')).toBe(12);
    expect(panelSpan({ ...base, spans: { notes: 8 } }, 'notes')).toBe(8);
  });

  it('drops sizes for panels that no longer exist and re-snaps stored heights', () => {
    const resolved = resolvePanelLayout(panels, { ...base, spans: { gone: 4, about: 4 }, heights: { gone: 300, notes: 333 } });
    expect(resolved.spans).toEqual({ about: 4 });
    expect(resolved.heights).toEqual({ notes: 340 });
  });

  it('accepts only allowed sizes from clients', () => {
    expect(PanelLayoutSchema.safeParse({ ...base, spans: { about: 6 }, heights: { about: 400 } }).success).toBe(true);
    expect(PanelLayoutSchema.safeParse({ ...base, spans: { about: 5 } }).success).toBe(false);
    expect(PanelLayoutSchema.safeParse({ ...base, heights: { about: 40 } }).success).toBe(false);
    expect(PanelLayoutSchema.safeParse({ ...base, heights: { 'Not An Id': 400 } }).success).toBe(false);
  });
});

describe('resizing panels', () => {
  const view = (save: ReturnType<typeof vi.fn>, layouts: Record<string, PanelLayout> = {}) => (
    <LayoutContext.Provider value={{ layouts, save }}>
      <CustomPanels layoutKey="k" panels={panels.map((p) => ({ ...p, content: <div>{p.label} body</div> }))} />
    </LayoutContext.Provider>
  );

  it('shows handles only while customising and resizes with the keyboard', () => {
    const save = vi.fn();
    render(view(save));
    expect(screen.queryByRole('button', { name: 'Resize About width' })).toBeNull();
    customise();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize Notes width' }), { key: 'ArrowRight' });
    expect(save).toHaveBeenLastCalledWith('k', expect.objectContaining({ half: [], spans: { notes: 8 } }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize About width' }), { key: 'ArrowLeft' });
    expect(save).toHaveBeenLastCalledWith('k', expect.objectContaining({ spans: { about: 8 } }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize About height' }), { key: 'ArrowDown' });
    // jsdom has no layout, so the starting height is the 120px minimum and one step adds 20.
    expect(save).toHaveBeenLastCalledWith('k', expect.objectContaining({ heights: { about: 140 } }));
  });

  it('fits a sized panel to its content again', () => {
    const save = vi.fn();
    render(view(save, { k: { ...base, heights: { about: 400 } } }));
    expect(screen.getByText('About body').parentElement!.style.height).toBe('400px');
    customise();
    fireEvent.click(screen.getByRole('button', { name: 'Fit About to its content' }));
    expect(save).toHaveBeenLastCalledWith('k', expect.objectContaining({ heights: {} }));
  });
});

describe('fixed tabs', () => {
  const tabs = [{ id: 'work_space', label: 'Work Space' }, { id: 'overview', label: 'Overview' }, { id: 'tasks', label: 'Tasks' }];
  const Tabs = () => {
    const t = useTabOrder('project_tabs', tabs, ['work_space']);
    return <div>{t.order.map((id) => <button key={id} type="button" {...t.tabProps(id)}>{id}</button>)}</div>;
  };

  it('keeps Work Space first even when a saved order says otherwise, and never moves it', () => {
    const save = vi.fn();
    render(
      <LayoutContext.Provider value={{ layouts: { project_tabs: { order: ['tasks', 'work_space', 'overview'], hidden: [], collapsed: [], half: [] } }, save }}>
        <Tabs />
      </LayoutContext.Provider>
    );
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['work_space', 'tasks', 'overview']);
    expect(screen.getByText('work_space').getAttribute('draggable')).toBeNull();
    fireEvent.keyDown(screen.getByText('work_space'), { key: 'ArrowRight', ctrlKey: true, shiftKey: true });
    expect(save).not.toHaveBeenCalled();
    // Another tab cannot be moved in front of it either.
    fireEvent.keyDown(screen.getByText('tasks'), { key: 'ArrowLeft', ctrlKey: true, shiftKey: true });
    expect(save).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByText('tasks'), { key: 'ArrowRight', ctrlKey: true, shiftKey: true });
    expect(save).toHaveBeenLastCalledWith('project_tabs', expect.objectContaining({ order: ['work_space', 'overview', 'tasks'] }));
  });
});

describe('panel shortcut', () => {
  it('collapses the panel holding focus with Alt+Shift+Z, and only that panel', () => {
    const save = vi.fn();
    render(
      <LayoutContext.Provider value={{ layouts: {}, save }}>
        <CustomPanels layoutKey="k" panels={panels.map((p) => ({ ...p, content: <div><button type="button">{p.label} action</button></div> }))} />
      </LayoutContext.Provider>
    );
    screen.getByRole('button', { name: 'Notes action' }).focus();
    fireEvent.keyDown(window, { key: 'Z', code: 'KeyZ', altKey: true, shiftKey: true });
    expect(save).toHaveBeenLastCalledWith('k', expect.objectContaining({ collapsed: ['notes'] }));
  });
});
