// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AskSearchComposer, ComposerServicesContext, type ComposerAttachments, type ComposerServices } from '@cwos/ui';

afterEach(cleanup);

const base: ComposerAttachments = {
  enabled: true,
  reason: null,
  providerName: 'OpenAI',
  accept: ['.pdf', '.docx', '.xlsx', '.txt', '.png', '.jpg'],
  maxFiles: 3,
  maxFileBytes: 1000,
  maxTotalBytes: 1500
};

const composer = (attachments: ComposerAttachments, onSubmit = vi.fn(), attachFromWorkspace: ComposerServices['attachFromWorkspace'] = async () => ({ files: [], records: [] })) => render(
  <ComposerServicesContext.Provider value={{ attachments, asks: true, suggest: async () => [], attachFromWorkspace, drafts: new Map() }}>
    <AskSearchComposer variant="home" onSubmit={onSubmit} />
  </ComposerServicesContext.Provider>
);
const menuItems = () => screen.getAllByRole('menuitem').map((item) => item.textContent);
const choose = (testId: string, files: File[]) => fireEvent.change(screen.getByTestId(testId), { target: { files } });

describe('AI & Search attachments', () => {
  it('offers two ways, closes on Escape, and says why when nothing can be attached', () => {
    composer(base);
    fireEvent.click(screen.getByRole('button', { name: 'Attach' }));
    expect(menuItems()).toEqual(['Add files and photos', 'Attach from Workspace']);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    cleanup();
    composer({ ...base, enabled: false, reason: 'No AI service is set up.' });
    fireEvent.click(screen.getByRole('button', { name: 'Attach' }));
    for (const item of screen.getAllByRole('menuitem')) expect((item as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('attach-reason').textContent).toBe('No AI service is set up.');
  });

  it('takes records of the workspace by their id, once each, and sends them with the question', async () => {
    const onSubmit = vi.fn();
    const record = { kind: 'task', id: 't1', name: 'Order glass', about: 'Task' };
    composer(base, onSubmit, async () => ({ files: [], records: [record] }));
    for (let i = 0; i < 2; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Attach' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Attach from Workspace' }));
      await waitFor(() => expect(screen.getAllByText('Order glass')).toHaveLength(1));
    }
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'When?' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(onSubmit).toHaveBeenCalledWith('When?', { text: 'When?', files: [], records: [record] });
    expect(screen.queryByText('Order glass')).toBeNull();
  });

  it('checks type, size and count before anything is sent, and removes one file at a time', () => {
    composer(base);
    choose('composer-file-input', [
      new File(['x'.repeat(10)], 'brief.pdf'), new File(['x'], 'model.dwg'), new File(['x'.repeat(2000)], 'huge.pdf'), new File(['x'.repeat(5)], 'site.png')
    ]);
    expect(screen.getByRole('alert').textContent).toContain('model.dwg cannot be read by the AI service.');
    expect(screen.getByRole('alert').textContent).toContain('huge.pdf is larger than');
    expect(screen.getByText('brief.pdf')).toBeTruthy();
    expect(screen.getByText('site.png')).toBeTruthy();
    expect(screen.getByText(/OpenAI for an answer/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove brief.pdf' }));
    expect(screen.queryByText('brief.pdf')).toBeNull();
    expect(screen.getByText('site.png')).toBeTruthy();
  });

  it('sends the question with the files, then clears them', () => {
    const onSubmit = vi.fn();
    composer(base, onSubmit);
    choose('composer-file-input', [new File(['x'.repeat(10)], 'brief.pdf')]);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Summarise this brief' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(onSubmit).toHaveBeenCalledWith('Summarise this brief', expect.objectContaining({ files: [expect.objectContaining({ file: expect.objectContaining({ name: 'brief.pdf' }) })] }));
    expect(screen.queryByText('brief.pdf')).toBeNull();
  });
});
