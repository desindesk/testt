// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ListStatus } from '../../packages/ui/src/components/Loading';
import { InlineStageEditor } from '../../packages/ui/src/projects/InlineStageEditor';

afterEach(cleanup);
const stage = { id: 's1', label: 'Concept', sortOrder: 0, isActive: true };

it('retries a failed load, keeps the draft when saving fails, and reports the draft', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue([stage]);
  const save = vi.fn().mockRejectedValue(new Error('Server refused'));
  const onClose = vi.fn();
  const onDraftChange = vi.fn();
  render(<InlineStageEditor mode="add" configuration={{ load, save, rename: vi.fn() }} onClose={onClose} onDraftChange={onDraftChange} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  const input = await screen.findByRole('textbox', { name: 'Stage name' });
  fireEvent.change(input, { target: { value: 'CONCEPT ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getByRole('alert').textContent).toContain('already exists');
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'Tender' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Server refused'));
  expect((input as HTMLInputElement).value).toBe('Tender');
  expect(onClose).not.toHaveBeenCalled();
  expect(onDraftChange).toHaveBeenLastCalledWith(true);
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledOnce();
});

it('tells loading, failed and offline lists apart', () => {
  const onRetry = vi.fn();
  const { rerender } = render(<ListStatus state="loading" label="Meetings" onRetry={onRetry} />);
  expect(screen.getByRole('status', { name: 'Loading Meetings' })).toBeTruthy();
  rerender(<ListStatus state="error" label="Meetings" onRetry={onRetry} />);
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledOnce();
  rerender(<ListStatus state="offline" label="Meetings" onRetry={onRetry} />);
  expect(screen.getByRole('status').textContent).toContain('offline');
});
