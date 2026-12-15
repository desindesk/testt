// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AskSearchComposer } from '../../packages/ui/src/shell/AskSearchComposer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('rotates only while an empty contextual composer is visible and inactive', () => {
  vi.useFakeTimers();
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  let onIntersection: IntersectionObserverCallback | undefined;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { onIntersection = callback; }
    observe() {}
    disconnect() {}
  });
  const { rerender } = render(<AskSearchComposer variant="dashboard" onSubmitQuery={() => undefined} />);
  const input = screen.getByRole('textbox', { name: 'Ask or search this Project' });
  const visible = (isIntersecting: boolean) => act(() =>
    onIntersection?.([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver)
  );
  const tick = () => act(() => { vi.advanceTimersByTime(4000); });
  expect(input.getAttribute('placeholder')).toBe('Ask or search this Project…');
  tick();
  expect(input.getAttribute('placeholder')).toBe('Ask or search this Project…');
  visible(true);
  tick();
  expect(input.getAttribute('placeholder')).toBe('Find a project drawing by name…');
  fireEvent.focus(input);
  tick();
  expect(input.getAttribute('placeholder')).toBe('Ask or search this Project…');
  fireEvent.change(input, { target: { value: 'draft query' } });
  fireEvent.blur(input);
  tick();
  expect((input as HTMLTextAreaElement).value).toBe('draft query');
  rerender(<AskSearchComposer variant="dashboard" isSubmitting onSubmitQuery={() => undefined} />);
  expect((input as HTMLTextAreaElement).disabled).toBe(true);
});

it('sends one request for a double submit and keeps Project suggestions out of the workspace composer', async () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  let finish: () => void = () => undefined;
  const onSubmitQuery = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
  render(<AskSearchComposer variant="bottom" scope="project" onSubmitQuery={onSubmitQuery} />);
  const input = screen.getByRole('textbox', { name: 'Ask or search this Project' });
  fireEvent.change(input, { target: { value: 'Plan' } });
  act(() => {
    fireEvent.submit(screen.getByRole('search'));
    fireEvent.submit(screen.getByRole('search'));
  });
  expect(onSubmitQuery).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  expect((input as HTMLTextAreaElement).value).toBe('');
});
