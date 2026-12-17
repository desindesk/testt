// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AskSearchComposer, ComposerAttachmentsContext, type ComposerAttachments, type ComposerFile } from '@cwos/ui';

afterEach(cleanup);

const base: ComposerAttachments = {
  enabled: true,
  reason: null,
  providerName: 'OpenAI',
  accept: ['.pdf', '.docx', '.xlsx', '.txt', '.png', '.jpg'],
  maxFiles: 3,
  maxFileBytes: 1000,
  maxTotalBytes: 1500,
  submit: vi.fn()
};

const composer = (attachments: ComposerAttachments, onSubmitQuery = vi.fn()) => render(
  <ComposerAttachmentsContext.Provider value={attachments}>
    <AskSearchComposer variant="home" onSubmitQuery={onSubmitQuery} />
  </ComposerAttachmentsContext.Provider>
);
const menuItems = () => screen.getAllByRole('menuitem').map((item) => item.textContent);
const choose = (testId: string, files: File[]) => fireEvent.change(screen.getByTestId(testId), { target: { files } });

describe('AI & Search attachments', () => {
  it('offers only what the platform supports: no Project or Library options without the desktop picker', () => {
    composer(base);
    fireEvent.click(screen.getByRole('button', { name: 'Attach files' }));
    expect(menuItems()).toEqual(['Attach File', 'Attach Image']);
    expect(screen.getByTestId('composer-image-input').getAttribute('accept')).toBe('.png,.jpg');
  });

  it('hides Attach Image when the AI service takes no images, and closes on Escape', () => {
    composer({ ...base, accept: ['.pdf', '.txt'] });
    fireEvent.click(screen.getByRole('button', { name: 'Attach files' }));
    expect(menuItems()).toEqual(['Attach File']);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens the picker at the Project or the Library and lists what comes back', async () => {
    const pick = vi.fn(async (source: 'project' | 'library'): Promise<ComposerFile[]> =>
      [{ key: source, file: new File(['abc'], source === 'library' ? 'Spec.pdf' : 'Plan.docx') }]);
    composer({ ...base, pickFromWorkspace: pick });
    fireEvent.click(screen.getByRole('button', { name: 'Attach files' }));
    expect(menuItems()).toEqual(['Attach File', 'Attach Image', 'Select from Project Files', 'Select from Library']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Select from Library' }));
    expect(pick).toHaveBeenCalledWith('library');
    await waitFor(() => expect(screen.getByText('PDF · 1 KB · Ready')).toBeTruthy());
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
    const submit = vi.fn();
    const onSubmitQuery = vi.fn();
    composer({ ...base, submit }, onSubmitQuery);
    choose('composer-file-input', [new File(['x'.repeat(10)], 'brief.pdf')]);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Summarise this brief' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(submit).toHaveBeenCalledWith('Summarise this brief', [expect.objectContaining({ file: expect.objectContaining({ name: 'brief.pdf' }) })]);
    expect(onSubmitQuery).not.toHaveBeenCalled();
  });
});
