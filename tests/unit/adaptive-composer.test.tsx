// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AskSearchComposer, ComposerServicesContext, type ComposerServices } from '@cwos/ui';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const services = (patch: Partial<ComposerServices> = {}): ComposerServices => ({
  attachments: null, asks: true, suggest: async () => [], attachFromWorkspace: async () => ({ files: [], records: [] }), drafts: new Map(), ...patch
});
const field = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });

it('has one quiet hint that does not change, and sends one question for a double submit', () => {
  const onSubmit = vi.fn();
  render(<AskSearchComposer variant="dashboard" onSubmit={onSubmit} />);
  expect(screen.getByRole('textbox', { name: 'Ask or search this Project' }).getAttribute('placeholder')).toBe('Ask or search your workspace...');
  type('Plan');
  act(() => { fireEvent.submit(screen.getByRole('search')); fireEvent.submit(screen.getByRole('search')); });
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(field().value).toBe('');
});

it('keeps what is not sent while the field is away, by its own name', () => {
  const shared = services();
  const at = (draftKey: string) => <ComposerServicesContext.Provider value={shared}><AskSearchComposer key={draftKey} draftKey={draftKey} variant="bottom" onSubmit={() => undefined} /></ComposerServicesContext.Provider>;
  const { rerender } = render(at('one'));
  type('half a question');
  rerender(at('two'));
  expect(field().value).toBe('');
  rerender(at('one'));
  expect(field().value).toBe('half a question');
});

it('while an answer is written the arrow is Stop, and Enter sends nothing', () => {
  const onSubmit = vi.fn(), onStop = vi.fn();
  render(<AskSearchComposer variant="bottom" generating onStop={onStop} onSubmit={onSubmit} />);
  type('next');
  fireEvent.keyDown(field(), { key: 'Enter' });
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(onStop).toHaveBeenCalledTimes(1);
});

it('a late list of records never replaces a newer one, and a failed one leaves only the question', async () => {
  vi.useFakeTimers();
  const waiting = new Map<string, { done: (names: string[]) => void; fail: () => void; signal: AbortSignal }>();
  const suggest: ComposerServices['suggest'] = (query, _inProject, signal) => new Promise((resolve, reject) => waiting.set(query, {
    signal, fail: () => reject(new Error('no')), done: (names) => resolve(names.map((name) => ({ id: name, title: name, about: 'Task', icon: null, open: () => undefined })))
  }));
  render(<ComposerServicesContext.Provider value={services({ suggest })}><AskSearchComposer variant="home" onSubmit={() => undefined} /></ComposerServicesContext.Provider>);
  const names = () => screen.queryAllByTestId('suggest-record').map((row) => row.textContent);
  type('Cou'); await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  type('Court'); await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  expect(waiting.get('Cou')!.signal.aborted).toBe(true);
  await act(async () => waiting.get('Court')!.done(['Courtyard']));
  await act(async () => waiting.get('Cou')!.done(['Coupling']));
  expect(names()).toEqual(['CourtyardTask']);
  type('Courts'); await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  await act(async () => waiting.get('Courts')!.fail());
  expect(names()).toEqual([]);
  expect(screen.getByTestId('suggest-ask').textContent).toBe('Ask AI “Courts”');
});
