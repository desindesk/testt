// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FileProblems, SidePanel, ToastHost, TransferDialog, eachFile, fileSizeText, isReachable, folderPlaces, hideToast, showToast, useRowKeys, type FilePlace } from '@cwos/ui';

afterEach(() => { cleanup(); act(() => hideToast()); vi.useRealTimers(); });

const source = (id: string, name: string) => ({ connectionId: id, providerKind: 'local_fs', displayName: name, state: 'connected', isFolderRoot: true, disconnectedAt: null });
const folder = (connectionId: string, relativePath: string) => ({ connectionId, isDirectory: true, relativePath, displayName: relativePath.split('/').pop()!, availability: 'available', id: `${connectionId}/${relativePath}` });

describe('Move to a folder (UX-103)', () => {
  const places = folderPlaces([folder('a', '04 Design Development'), folder('a', '04 Design Development/Sketches'), { ...folder('a', 'Locked'), availability: 'permission_revoked' }, folder('b', 'Archive')], [source('a', 'Courtyard House'), source('b', 'Studio NAS')], (e) => e.id);
  const file = { displayName: 'A-101.dwg', connectionId: 'a', relativePath: 'A-101.dwg' };
  const open = (onSubmit = vi.fn(async (_place: FilePlace, _options: unknown) => []), onNewFolder = vi.fn(async () => undefined)) => {
    render(<TransferDialog operation="move" files={[file]} places={places} onNewFolder={onNewFolder} onSubmit={onSubmit} onClose={() => undefined} />);
    return { onSubmit, onNewFolder };
  };

  it('offers real folders only, and none that cannot be opened', () => {
    expect(places.map((p) => p.name)).toEqual(['Courtyard House', 'Studio NAS', '04 Design Development', 'Sketches', 'Archive']);
  });
  it('starts in the folder of the file, names the chosen one on the button, and shows no technical word', async () => {
    const { onSubmit } = open();
    const dialog = screen.getByRole('dialog', { name: 'Move “A-101.dwg”' });
    expect((within(dialog).getByRole('button', { name: 'Already in this folder' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getByText('04 Design Development'));
    expect(within(dialog).queryByText(/different storage/)).toBeNull();
    expect(dialog.textContent).not.toMatch(/local_fs|copy-verify|policy|identity/i);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to 04 Design Development' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]).toMatchObject([{ connectionId: 'a', path: '04 Design Development' }, { collisionPolicy: 'keep_both', crossProviderApproved: undefined }]);
  });
  it('says what happens between two kinds of storage, and passes that on as the approval', async () => {
    const { onSubmit } = open();
    fireEvent.click(screen.getByText('Studio NAS'));
    expect(screen.getByText('These folders are on different storage. The app copies the file, checks it, then deletes the original.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Move to Studio NAS' }));
    await waitFor(() => expect(onSubmit.mock.calls[0]![1]).toMatchObject({ crossProviderApproved: true }));
  });
  it('keeps the dialog and the reason when the move fails', async () => {
    open(vi.fn(async () => { throw new Error('The network drive cannot be reached.'); }));
    fireEvent.click(screen.getByText('04 Design Development'));
    fireEvent.click(screen.getByRole('button', { name: 'Move to 04 Design Development' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The network drive cannot be reached.');
  });
  it('finds a folder by name and makes a new one in the chosen folder', async () => {
    const { onNewFolder } = open();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search folders' }), { target: { value: 'sket' } });
    fireEvent.click(screen.getByText('Sketches'));
    expect(screen.queryByText('Archive')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New Folder in Sketches' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New folder name' }), { target: { value: 'Facade' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(onNewFolder).toHaveBeenCalledWith(expect.objectContaining({ path: '04 Design Development/Sketches' }), 'Facade'));
  });
});

describe('Changing several files (UX-108)', () => {
  it('goes on after a failure and lists it by name', async () => {
    const done: string[] = [];
    const list = await eachFile([{ displayName: 'a' }, { displayName: 'b' }, { displayName: 'c' }], async (f) => { if (f.displayName === 'b') throw new Error('Open in AutoCAD.'); done.push(f.displayName); });
    expect(done).toEqual(['a', 'c']);
    render(<FileProblems failures={{ total: 3, list }} onDismiss={() => undefined} />);
    expect(screen.getByRole('alert').textContent).toContain('1 of 3 files were not changed');
    expect(screen.getByText('b: Open in AutoCAD.')).toBeTruthy();
  });
  it('can move a drawing that search cannot read inside', () => {
    expect(['available', 'unindexed_unsupported', 'storage_unavailable', 'permission_revoked'].map((availability) => isReachable({ availability }))).toEqual([true, true, false, false]);
  });
  it('writes sizes people can read', () => expect([0, 900, 1536, 5 * 1024 ** 3, null].map((n) => fileSizeText(n))).toEqual(['0 B', '900 B', '1.5 KB', '5.0 GB', 'Not known']));
});

describe('Keys in a list (UX-110)', () => {
  const List = () => {
    const keys = useRowKeys();
    return <div data-testid="list" {...keys}>{['one', 'two', 'three'].map((id) => <div key={id} data-row={id} role="row"><button>Stage {id}</button><button>Actions {id}</button></div>)}</div>;
  };
  it('is one tab stop, moves by row with Up and Down, and reaches the controls of a row with Right', () => {
    render(<List />);
    const rows = screen.getAllByRole('row');
    expect(rows.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    expect(screen.getAllByRole('button').every((b) => b.tabIndex === -1)).toBe(true);
    rows[0]!.focus();
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    press('ArrowDown');
    expect(document.activeElement).toBe(rows[1]);
    expect(rows.map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
    press('End'); expect(document.activeElement).toBe(rows[2]);
    press('ArrowDown'); expect(document.activeElement).toBe(rows[2]);
    press('Home'); expect(document.activeElement).toBe(rows[0]);
    press('ArrowRight'); press('ArrowRight');
    expect(document.activeElement!.textContent).toBe('Actions one');
    press('Escape'); expect(document.activeElement).toBe(rows[0]);
  });
});

describe('Side panel and messages (UX-120, UX-122)', () => {
  it('asks before typed text is lost, and closes at once when nothing was typed', () => {
    const onClose = vi.fn();
    const { rerender } = render(<SidePanel title="New Task" dirty onClose={onClose}><input aria-label="Title" /></SidePanel>);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Title' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<SidePanel title="New Task" onClose={onClose}><input aria-label="Title" /></SidePanel>);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
  it('shows one message at a time, keeps Undo for ten seconds and runs it once', () => {
    vi.useFakeTimers();
    render(<ToastHost />);
    const undo = vi.fn();
    act(() => showToast('First'));
    act(() => showToast('Task moved to Trash', undo));
    expect(screen.queryByText('First')).toBeNull();
    act(() => { vi.advanceTimersByTime(9_000); });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('toast')).toBeNull();
    act(() => showToast('Saved'));
    act(() => { vi.advanceTimersByTime(5_100); });
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});
