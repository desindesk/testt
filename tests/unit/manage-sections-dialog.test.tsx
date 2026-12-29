// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ManageSectionsDialog, PopoverMenu, type ManagedSectionNode } from '@cwos/ui';

afterEach(cleanup);

const SAMPLE_SECTIONS: ManagedSectionNode[] = [
  { id: 's1', name: 'Architecture', parentId: null, sortOrder: 0, itemCount: 3 },
  { id: 's2', name: 'Interiors', parentId: null, sortOrder: 1, itemCount: 1 },
  { id: 'sub1', name: 'Residential', parentId: 's1', sortOrder: 0, itemCount: 2 },
  { id: 'sub2', name: 'Villas', parentId: 'sub1', sortOrder: 0, itemCount: 1 }
];

describe('Universal Manage Sections Rule & ManageSectionsDialog', () => {
  it('displays 3-level hierarchy, enforces maxDepth=3, and supports create, rename, reorder, and safe confirmed removal', async () => {
    const onCreate = vi.fn();
    const onRename = vi.fn();
    const onReorder = vi.fn();
    const onRemove = vi.fn();

    render(
      <ManageSectionsDialog
        open
        onClose={vi.fn()}
        sections={SAMPLE_SECTIONS}
        maxDepth={3}
        itemNoun="files and folders"
        onCreateSection={onCreate}
        onRenameSection={onRename}
        onReorderSection={onReorder}
        onRemoveSection={onRemove}
      />
    );

    expect(screen.getByTestId('manage-sections-dialog')).toBeTruthy();
    // Level 1 and Level 2 allow Add Subsection; Level 3 (Villas) does not
    expect(screen.getByRole('button', { name: 'Add Subsection to Architecture' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Subsection to Residential' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add Subsection to Villas' })).toBeNull();

    // Create a main section
    fireEvent.click(screen.getByTestId('manage-sections-add-btn'));
    const createForm = screen.getByTestId('manage-sections-create-form');
    fireEvent.change(within(createForm).getByPlaceholderText('Section name'), { target: { value: 'Landscape' } });
    fireEvent.click(within(createForm).getByRole('button', { name: 'Add Section' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith('Landscape', null));

    // Reorder: Move Architecture up is disabled (first), Move down works
    expect((screen.getByRole('button', { name: 'Move Architecture up' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Move Architecture down' }));
    await waitFor(() => expect(onReorder).toHaveBeenCalledWith('s1', 1));

    // Rename
    fireEvent.click(screen.getByRole('button', { name: 'Rename Interiors' }));
    const renameInput = screen.getByRole('textbox', { name: 'Rename Interiors' });
    fireEvent.change(renameInput, { target: { value: 'Interior Design' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onRename).toHaveBeenCalledWith('s2', 'Interior Design'));

    // Safe removal requires red Confirm dialog; Cancel does not remove
    fireEvent.click(screen.getByRole('button', { name: 'Remove Architecture' }));
    const confirmBtn = await screen.findByTestId('confirm-dialog-confirm');
    expect(confirmBtn.textContent).toBe('Confirm');
    expect(confirmBtn.className).toContain('ant-btn-dangerous');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onRemove).not.toHaveBeenCalled();

    // Confirm executes removal once
    fireEvent.click(screen.getByRole('button', { name: 'Remove Architecture' }));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(onRemove).toHaveBeenCalledWith('s1'));
  });

  it('renders Manage Sections as a direct icon button when it is the only action in an overflow menu', () => {
    const onOpen = vi.fn();
    render(
      <PopoverMenu
        triggerLabel="⋯"
        ariaLabel="Section actions"
        items={[{ id: 'manage-sections', label: 'Manage Sections', onSelect: onOpen }]}
      />
    );
    const btn = screen.getByRole('button', { name: 'Manage Sections' });
    expect(btn.getAttribute('aria-haspopup')).toBeNull();
    fireEvent.click(btn);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
