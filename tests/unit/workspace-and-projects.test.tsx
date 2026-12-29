// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserWorkSpacePreferencesSchema } from '@cwos/api-contracts';
import { AddFromWorkspaceDialog, ConvertToProjectDialog, GlobalHeader, MyWorkProjects, forgetPlaces, ToastHost, AddToProjectsDialog, DEFAULT_FILE_VIEW, ProjectMark, ProjectShell, ProjectsBrowserView, WorkSpaceView, WORKSPACE_FILE_VIEW, type ProjectChoice, type WorkSpaceEntryItem, type WorkSpaceViewProps } from '@cwos/ui';

afterEach(() => { cleanup(); forgetPlaces(); });

const file = (path: string, more: Partial<WorkSpaceEntryItem> = {}): WorkSpaceEntryItem => ({
  inclusionId: `id:${path}`, sourceIdentityId: `s:${path}`, overlappingInclusionIds: [], connectionId: 'c1', connectionDisplayName: 'References', providerKind: 'local_fs', relativePath: path, parentRelativePath: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '',
  isDirectory: !path.includes('.'), isFolderRoot: !path, displayName: path.split('/').at(-1) || 'References', availability: 'available', hiddenFromSection: false, detectedApplication: 'Other', fileSizeBytes: 5_000_000, description: null, stage: null, progress: null,
  referenceNumber: 'REF-7', rowRevision: 1, fieldRevisions: {}, lastModifiedAt: '2026-12-24T12:00:00Z', storageLocationLabel: `C:\\Studio\\${path}`, pinned: false, syncState: 'server_accepted', ...more
});
/** The search of a page stands in the header. */
const header = <GlobalHeader sidebarOpen onToggleSidebar={() => undefined} onSearch={() => undefined} isOffline={false} unreadNotificationsCount={0} onOpenNotifications={() => undefined} />;
const nothing = async () => undefined;
const files = (props: Partial<WorkSpaceViewProps> = {}) => {
  const all = {
    area: 'workspace', projectId: 'me', projectName: 'Workspace', effectiveAccess: 'full', orgLifecycle: 'active', projectLifecycle: 'active', isOffline: false, hasDesktopCompanion: true, approvedStages: [], preferences: DEFAULT_FILE_VIEW,
    connections: [{ connectionId: 'c1', providerKind: 'local_fs', displayName: 'References', state: 'connected', entryCount: 3, isFolderRoot: true, disconnectedAt: null }], entries: ['', 'Stone', 'Stone/Granite.pdf', 'Brief.txt'].map((path) => file(path)),
    temporaryDashboardFilter: null, includeHidden: false, clipboardItem: null, onUpdatePreferences: vi.fn(), onClearDashboardFilter: vi.fn(), onToggleIncludeHidden: vi.fn(), onAddFiles: vi.fn(), onAddFolder: vi.fn(), onCreateFolder: vi.fn(nothing), onOpenFile: vi.fn(nothing),
    onShowInFolder: vi.fn(nothing), onRenameEntry: nothing, onDeleteFromStorage: nothing, onSetClipboard: vi.fn(), onPasteIntoFolder: nothing, onTransferFile: nothing, onFilesChanged: nothing, onSetVisibility: nothing, onRemoveInclusion: nothing, onRestoreInclusion: nothing, onTogglePin: vi.fn(nothing),
    onDisconnectConnection: nothing, onReconnectConnection: nothing, onLocateEntry: nothing, onUpdateMetadata: vi.fn(nothing), onUpdateMany: async () => [], onOpenFolder: vi.fn(), onAddToProjects: vi.fn(), onAddToBoard: vi.fn(), onCopyLink: vi.fn(), onReload: vi.fn(), ...props
  } as WorkSpaceViewProps;
  return { ...render(<>{header}<WorkSpaceView {...all} /></>), all };
};
const menuOf = (id: string, unfold = true) => { fireEvent.contextMenu(document.querySelector(`[data-row="${id}"]`)!, { clientX: 10, clientY: 10 }); if (unfold && screen.queryByText('More…')) fireEvent.click(screen.getByText('More…')); return screen.getAllByRole('menuitem').map((item) => item.querySelector('.ant-menu-title-content')?.textContent?.replace(/(Enter|Space|F2|Del|Ctrl\+.*)$/, '') ?? ''); };

describe('Files outside Projects', () => {
  it('offers one menu for a file, with Add to Projects, Show Source Location, and never removed actions', () => {
    const { all } = files();
    const items = menuOf('id:Stone/Granite.pdf');
    for (const label of ['Open', 'File Details', 'Pin', 'Copy Link', 'Rename', 'Set Stage…', 'Remove from My Work', 'Show Source Location', 'Add to Projects…', 'Add to Board', 'Move to…', 'Copy to…', 'Delete from Storage…']) expect(items, label).toContain(label);
    for (const removed of ['Preview', 'Select', 'Copy Path', 'Set Progress…', 'Hide']) expect(items, removed).not.toContain(removed);
    fireEvent.click(screen.getByText('Add to Projects…'));
    expect(all.onAddToProjects).toHaveBeenCalledWith([expect.objectContaining({ inclusionId: 'id:Stone/Granite.pdf' })]);
  });

  it('starts the menu with what people do most, and the rest behind More…', () => {
    files();
    expect(menuOf('id:Stone/Granite.pdf', false)).toEqual(['Open', 'File Details', 'Pin', 'Copy Link', 'Rename', 'Remove from My Work', 'Add to Projects…', 'More…']);
    fireEvent.click(screen.getByText('More…'));
    const first = screen.getAllByRole('menuitem')[7]!;
    expect(first.textContent).not.toBe('More…');
    expect(document.activeElement).toBe(first);
  });

  it('leads a browser to the desktop app inside Add Files / Folders popover instead of dead options', () => {
    const { unmount } = files({ hasDesktopCompanion: false, desktopApp: { link: 'creativeworkos://open/workspace', download: null }, page: { title: 'Others', about: 'others', switcher: null } });
    expect(screen.queryByTestId('ws-new-folder-btn')).toBeNull();
    // Primary + Add in Row 1 opens the Add Files / Folders popover with Local Disk card & desktop app CTA
    fireEvent.click(screen.getByTestId('ws-add'));
    expect(screen.getByTestId('add-files-popover')).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Open the desktop app' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Get the desktop app' })).toBeNull();
    unmount();
    files({ hasDesktopCompanion: false, desktopApp: { link: 'creativeworkos://open/workspace', download: 'https://studio.example/app' }, page: { title: 'Others', about: 'others', switcher: null } });
    fireEvent.click(screen.getByTestId('ws-more'));
    fireEvent.click(screen.getByText('Add files in the desktop app…'));
    expect(screen.getByRole('button', { name: 'Get the desktop app' })).toBeTruthy();
  });

  it('starts the menu of a Project file with Stage (no Set Progress), and says whom Hide concerns', () => {
    const { all } = files({ area: 'project', approvedStages: [{ id: 'c', label: 'Concept', sortOrder: 0, isActive: true }] as never });
    expect(menuOf('id:Brief.txt', false)).toEqual(['Open', 'File Details', 'Pin', 'Copy Link', 'Rename', 'Set Stage…', 'Remove from Project', 'More…']);
    fireEvent.click(screen.getByText('More…'));
    expect(screen.getByText('Hide for everyone')).toBeTruthy();
    fireEvent.click(screen.getByText('File Details'));
    fireEvent.mouseDown(within(screen.getByTestId('ws-details-popover')).getByLabelText('Stage for Brief.txt'));
    fireEvent.click(screen.getByTitle('Concept'));
    expect(all.onUpdateMetadata).toHaveBeenCalledWith(expect.objectContaining({ inclusionId: 'id:Brief.txt' }), { stage: 'Concept' });
  });

  it('gives a browser two ways to add a file to a Project inside the Add Files / Folders popover', () => {
    const add = vi.fn();
    files({ area: 'project', hasDesktopCompanion: false, onAddFromWorkspace: add, desktopApp: { link: 'creativeworkos://open/projects', download: null } });
    expect(screen.queryByTestId('ws-new-folder-btn')).toBeNull();
    fireEvent.click(screen.getByTestId('ws-add'));
    expect(screen.getByTestId('add-files-popover')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open the desktop app' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('add-from-workspace-btn'));
    expect(add).toHaveBeenCalled();
  });

  it('starts without Stage and Progress in Others, and shows the Stage column when set', () => {
    const { all } = files({ preferences: WORKSPACE_FILE_VIEW });
    expect([...document.querySelectorAll('[role="columnheader"]')].map((head) => head.textContent)).toEqual(['Name', 'Description', 'Actions']);
    menuOf('id:Brief.txt');
    fireEvent.click(screen.getByText('Set Stage…'));
    expect(all.onUpdatePreferences).toHaveBeenCalledWith(expect.objectContaining({ hiddenColumns: ['progress', 'application', 'referenceNumber'] }));
  });

  it('does not rename, remove or delete the registered folder itself', () => {
    files();
    const items = menuOf('id:');
    expect(items).toContain('Disconnect folder…');
    for (const label of ['Rename', 'Delete from Storage…', 'Remove from My Work', 'Hide']) expect(items, label).not.toContain(label);
  });

  it('gives a person who can only view no way to change or pass on a file', () => {
    files({ area: 'project', effectiveAccess: 'view' });
    expect(screen.queryByTestId('ws-add')).toBeNull();
    expect(screen.queryByTestId('ws-new-folder-btn')).toBeNull();
    const items = menuOf('id:Brief.txt');
    expect(items).toContain('Open');
    for (const label of ['Add to other Projects…', 'Rename', 'Move to…', 'Cut', 'Set Stage…', 'Hide', 'Remove from Project', 'Delete from Storage…']) expect(items, label).not.toContain(label);
  });

  it('keeps the Project tools in their order, with search in the header, and shows no removed field', () => {
    files({ area: 'project', onAddFromWorkspace: vi.fn() });
    expect([...screen.getByTestId('ws-toolbar').querySelectorAll('button')].map((button) => button.dataset.testid).filter(Boolean)).toEqual(['ws-add']);
    expect([...screen.getByTestId('ws-secondary-toolbar').querySelectorAll('button')].map((button) => button.dataset.testid).filter(Boolean)).toEqual(['ws-new-folder-btn', 'ws-view', 'ws-more']);
    // One search only, in the header, and it filters this list.
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
    fireEvent.change(screen.getByTestId('ws-search'), { target: { value: 'granite' } });
    expect(document.querySelector('[data-row="id:Brief.txt"]')).toBeNull();
    expect(document.querySelector('[data-row="id:Stone/Granite.pdf"]')).toBeTruthy();
    fireEvent.change(screen.getByTestId('ws-search'), { target: { value: '' } });
    expect([...document.querySelectorAll('[role="columnheader"]')].map((head) => head.textContent)).toEqual(['Name', 'Description', 'Stage', 'Progress', 'Application', 'Reference No.', 'Actions']);
    fireEvent.click(screen.getByTestId('ws-view'));
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual(['Description', 'Stage', 'Progress', 'Application', 'Reference No.', 'Storage', 'Number of files in folders']);
    expect(document.body.textContent).not.toMatch(/Availability|4\.8 MB|2026/);
  });

  it('shows the date, the size and the reference number in File Details only', () => {
    files();
    fireEvent.keyDown(document.querySelector('[data-row="id:Brief.txt"]')!, { key: ' ' });
    const details = screen.getByTestId('ws-details-popover').textContent;
    for (const text of ['REF-7', '4.8 MB', '2026', 'C:\\Studio\\Brief.txt', 'Local Disk']) expect(details).toContain(text);
    // What is as it should be is not worth a line, and nothing is said twice.
    expect(details).not.toMatch(/Available|Application/);
  });

  it('marks the file of the address without closing a menu or taking the search field that is already in use', async () => {
    const waitPastTheMark = () => act(() => new Promise<void>((done) => { setTimeout(done, 120); }));
    files({ focusId: 'Brief.txt', entries: ['', 'Brief.txt'].map((path) => file(path, path ? { inclusionId: path } : {})) });
    fireEvent.click(screen.getByTestId('ws-more'));
    expect(screen.getByRole('menu')).toBeTruthy();
    await waitPastTheMark();
    expect(screen.getByRole('menu')).toBeTruthy();
    cleanup();
    files({ focusId: 'Brief.txt', entries: ['', 'Brief.txt'].map((path) => file(path, path ? { inclusionId: path } : {})) });
    await waitPastTheMark();
    expect((document.activeElement as HTMLElement).dataset.row).toBe('Brief.txt');
  });

  it('offers Undo after taking a file out, and says so when that is refused', async () => {
    const onRemoveInclusion = vi.fn(nothing), onRestoreInclusion = vi.fn(nothing);
    files({ onRemoveInclusion, onRestoreInclusion, entries: ['', 'Brief.txt'].map((path) => file(path)) });
    render(<ToastHost />);
    const remove = async () => {
      fireEvent.contextMenu(screen.getByText('Brief.txt'));
      fireEvent.click(await screen.findByText(/^Remove from (Project|My Work)$/));
      const confirmBtn = await screen.findByTestId('confirm-dialog-confirm');
      expect(confirmBtn.textContent).toBe('Confirm');
      fireEvent.click(confirmBtn);
      await screen.findByText(/The file stays in your storage\.$/);
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    };
    await remove();
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('Brief.txt is back'));
    expect(onRestoreInclusion).toHaveBeenCalledWith(expect.objectContaining({ displayName: 'Brief.txt' }));
    onRestoreInclusion.mockRejectedValueOnce(new Error('You can no longer change this Project.'));
    await remove();
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('You can no longer change this Project.'));
  });

  it('names the hidden items before it shows them again', async () => {
    const onSetVisibility = vi.fn(nothing);
    const { all } = files({ includeHidden: true, onSetVisibility, entries: ['', 'Stone', 'Stone/Granite.pdf', 'Brief.txt'].map((path) => file(path, { hiddenFromSection: path === 'Brief.txt' })) });
    fireEvent.click(screen.getByTestId('ws-view'));
    fireEvent.click(screen.getByText('Restore Hidden Items…'));
    const dialog = await screen.findByRole('dialog', { name: 'Show 1 hidden item again?' });
    expect(dialog.textContent).toContain('Brief.txt');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show again' }));
    await waitFor(() => expect(onSetVisibility).toHaveBeenCalledWith(expect.objectContaining({ displayName: 'Brief.txt' }), false));
    expect(onSetVisibility).toHaveBeenCalledTimes(1);
    expect(all.onToggleIncludeHidden).not.toHaveBeenCalledWith(true);
  });

  it('refuses a folder name that is taken, and makes the folder once', async () => {
    const { all } = files({ area: 'project' });
    fireEvent.keyDown(window, { key: 'N', ctrlKey: true, shiftKey: true });
    // It stands in the list at once, with its name ready to be written over.
    const name = () => within(screen.getByTestId('ws-new-folder')).getByLabelText('Folder name') as HTMLInputElement;
    expect(name().value).toBe('New Folder');
    fireEvent.change(name(), { target: { value: 'stone' } });
    fireEvent.keyDown(name(), { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toContain('“stone” is already used here');
    expect(all.onCreateFolder).not.toHaveBeenCalled();
    fireEvent.change(name(), { target: { value: 'Timber' } });
    fireEvent.keyDown(name(), { key: 'Enter' });
    await waitFor(() => expect(all.onCreateFolder).toHaveBeenCalledTimes(1));
    expect(all.onCreateFolder).toHaveBeenCalledWith(expect.objectContaining({ folderName: 'Timber' }));
    await waitFor(() => expect(screen.queryByTestId('ws-new-folder')).toBeNull());
    // Escape makes nothing.
    fireEvent.keyDown(window, { key: 'N', ctrlKey: true, shiftKey: true });
    fireEvent.keyDown(name(), { key: 'Escape' });
    expect(screen.queryByTestId('ws-new-folder')).toBeNull();
    expect(all.onCreateFolder).toHaveBeenCalledTimes(1);
  });

  it('writes a new name in its place, and keeps the old one with Escape or when nothing is written', async () => {
    const onRenameEntry = vi.fn(nothing);
    files({ onRenameEntry });
    const start = () => { fireEvent.keyDown(document.querySelector('[data-row="id:Brief.txt"]')!, { key: 'F2' }); return screen.getByLabelText('New name') as HTMLInputElement; };
    const field = start();
    expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(['Brief.txt', 0, 5]);
    fireEvent.change(field, { target: { value: ' ' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toBe('Type a name.');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByLabelText('New name')).toBeNull();
    expect(onRenameEntry).not.toHaveBeenCalled();
    fireEvent.change(start(), { target: { value: 'Agreed brief.txt' } });
    fireEvent.blur(screen.getByLabelText('New name'));
    await waitFor(() => expect(onRenameEntry).toHaveBeenCalledWith(expect.objectContaining({ inclusionId: 'id:Brief.txt' }), 'Agreed brief.txt'));
  });
});

describe('My Work', () => {
  const project = (id: string, name: string, lifecycle = 'active') => ({ id, name, lifecycle }) as never;

  it('shows active Projects in All, the last opened first, and filters them with the search of the header', () => {
    const open = vi.fn();
    files({ page: { title: 'My Work', about: 'my_work', switcher: null, projects: <MyWorkProjects projects={[project('a', 'Atrium'), project('b', 'Bath house'), project('c', 'Closed', 'archived')]} loadState="ready" recentProjectIds={['b']} onOpen={open} onShowAll={vi.fn()} onNewProject={vi.fn()} /> } });
    const cards = () => [...screen.getByTestId('mywork-projects').querySelectorAll<HTMLElement>('[data-testid^="mywork-project-"]')].map((card) => card.title).filter(Boolean);
    expect(cards()).toEqual(['Bath house', 'Atrium']);
    expect(screen.getAllByRole('heading', { level: 2 }).map((head) => head.textContent)).toEqual(['Projects', 'Others']);
    // Independent View controls sit beside Projects and Others, with no shared View in the top PageHead.
    expect(screen.getByTestId('mywork-projects-view')).toBeTruthy();
    expect(screen.getByTestId('mywork-others-header')).toBeTruthy();
    expect(within(screen.getByTestId('mywork-others-tools')).getByTestId('ws-view')).toBeTruthy();
    // Adding files belongs to Others.
    expect(screen.queryByTestId('ws-add')).toBeNull();
    fireEvent.change(screen.getByTestId('ws-search'), { target: { value: 'atr' } });
    expect(cards()).toEqual(['Atrium']);
    expect(document.querySelector('[data-row="id:Brief.txt"]')).toBeNull();
    fireEvent.click(screen.getByTestId('mywork-project-a'));
    expect(open).toHaveBeenCalledWith('a');
  });

  it('offers Convert to Project for own files only, and not to a person who may only look', () => {
    const convert = vi.fn();
    files({ onConvertToProject: convert });
    menuOf('id:Brief.txt', false);
    fireEvent.click(screen.getByText('Convert to Project…'));
    expect(convert).toHaveBeenCalledWith([expect.objectContaining({ inclusionId: 'id:Brief.txt' })]);
    cleanup();
    files({ onConvertToProject: convert, effectiveAccess: 'view' });
    expect(menuOf('id:Brief.txt')).not.toContain('Convert to Project…');
  });

  it('makes the Project once, says who will see the files, and tries again only with what did not arrive', async () => {
    const create = vi.fn(async (_input: { projectId: string; name: string }) => undefined), open = vi.fn(), close = vi.fn();
    const add = vi.fn().mockResolvedValueOnce([{ name: 'Brief.txt', project: 'Stone', reason: 'You cannot pass it on.' }]).mockResolvedValueOnce([]);
    render(<ConvertToProjectDialog items={[file('Stone'), file('Brief.txt')]} sections={[]} subsections={[]} onCreate={create} onAdd={add} onOpen={open} onClose={close} />);
    expect(document.body.textContent).toContain('Admins and Owners, see their names and everything inside the folders');
    expect((screen.getByTestId('convert-confirm') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Project name/), { target: { value: '  Stone house ' } });
    fireEvent.click(screen.getByTestId('convert-confirm'));
    await screen.findByText(/You cannot pass it on/);
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('convert-confirm'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(create.mock.calls[0]![0].projectId));
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0].name).toBe('Stone house');
    expect(add.mock.calls[1]![0].map((item: WorkSpaceEntryItem) => item.displayName)).toEqual(['Brief.txt']);
  });
});

describe('Add to Projects', () => {
  const projects: ProjectChoice[] = [
    { id: 'p1', name: 'Hill View Villa', place: 'Architecture', pinned: true, recent: false }, { id: 'p2', name: 'Riverside House', place: 'Architecture', pinned: false, recent: true },
    { id: 'p3', name: 'Closed Project', place: '', pinned: false, recent: false, reason: 'You do not have permission to add files here.' }
  ];
  it('shows the original by default, says so, and blocks a Project without permission', async () => {
    const onAdd = vi.fn(async () => []), onClose = vi.fn();
    render(<AddToProjectsDialog items={[file('Brief.txt')]} projects={projects} canCopy loadPlaces={async () => []} onAdd={onAdd} onCopy={vi.fn()} onClose={onClose} />);
    expect((screen.getByRole('radio', { name: /original stays where it is/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: /Closed Project/ }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('add-to-project-confirm') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Hill View Villa/ }));
    expect(screen.getByTestId('add-review').textContent).toContain('Your description, Stage and Progress stay with you');
    // A second click while the first still runs does nothing.
    fireEvent.click(screen.getByTestId('add-to-project-confirm'));
    fireEvent.click(screen.getByTestId('add-to-project-confirm'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith([expect.objectContaining({ displayName: 'Brief.txt' })], ['p1']);
  });

  it('names what did not arrive and tries only that again', async () => {
    const onAdd = vi.fn().mockResolvedValueOnce([{ name: 'Brief.txt', project: 'Hill View Villa', reason: 'Storage is currently unavailable.' }]).mockResolvedValueOnce([]);
    render(<AddToProjectsDialog items={[file('Brief.txt'), file('Stone/Granite.pdf')]} projects={projects} canCopy={false} loadPlaces={async () => []} onAdd={onAdd} onCopy={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Hill View Villa/ }));
    fireEvent.click(screen.getByTestId('add-to-project-confirm'));
    await screen.findByText('Some items could not be added.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(2));
    expect(onAdd.mock.calls[1]![0].map((item: WorkSpaceEntryItem) => item.displayName)).toEqual(['Brief.txt']);
  });

  it('says when My Work could not be read, and never calls it empty', async () => {
    render(<AddFromWorkspaceDialog projectName="Villa" load={async () => { throw new Error('The server did not answer'); }} onAdd={vi.fn()} onOpenWorkspace={vi.fn()} onClose={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toContain('The server did not answer');
    expect(document.body.textContent).not.toContain('Nothing is in My Work');
  });
});

describe('Projects page', () => {
  const page = (props = {}) => render(<ProjectsBrowserView projects={[{ id: 'p1', name: 'Hill View Villa', sectionId: 's1', description: 'A house on a slope', effectiveAccess: 'full' }]} sections={[{ id: 's1', name: 'Architecture', sortOrder: 0, rowRevision: 1 }]} subsections={[]}
    facts={new Map([['p1', { storage: ['nas_smb'] }]])} canCreateProject canManageHierarchy readOnlyOrg={false} onOpenProject={vi.fn()} onChangeView={vi.fn()} onUpdateProject={vi.fn()} onTogglePinProject={vi.fn()} {...props} />);

  it('shows the picture and the name, and Description and Storage only when asked for', () => {
    const { rerender, unmount } = page();
    expect(document.body.textContent).not.toMatch(/A house on a slope|Network|Stage|Progress|Owner|Created by/);
    unmount();
    void rerender;
    page({ view: { showDescription: true, showStorage: true } });
    expect(screen.getByTestId('project-description-p1').textContent).toBe('A house on a slope');
    expect(screen.getByTestId('project-storage-p1').textContent).toContain('NAS');
    fireEvent.click(screen.getByTestId('projects-view'));
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual(['Description', 'Storage']);
  });

  it('opens with one click on the name, and never from the menu', () => {
    const onOpenProject = vi.fn();
    page({ onOpenProject });
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Hill View Villa' }));
    fireEvent.click(screen.getByText('Rename'));
    expect(onOpenProject).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByTestId('project-name-p1'));
    expect(onOpenProject).toHaveBeenCalledWith('p1');
  });

  it('writes whole letters on a Project without a cover', () => {
    render(<><ProjectMark name="Hill View Villa" /><ProjectMark name="கோவில் தோட்டம்" /></>);
    expect(screen.getAllByTestId('project-neutral-thumbnail').map((mark) => mark.textContent)).toEqual(['HV', 'கோதோ']);
  });
});

describe('Project tabs', () => {
  const shell = (activeDestination: 'work_space' | 'notes' | 'team') => render(<ProjectShell projectName="Villa" activeDestination={activeDestination} dashboardOpen={false} moreActions={[{ id: 'export', label: 'Export Project Data', onSelect: vi.fn() }]} onOpenDashboard={vi.fn()} onSelectDestination={vi.fn()} dashboardContent={null}>x</ProjectShell>);
  it('stand in the one approved order, with Notes and Documents inside Overview', () => {
    const { unmount } = shell('notes');
    const tabs = [...document.querySelectorAll<HTMLElement>('[data-testid^="project-tab-"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Project Files', 'Overview', 'Project Tasks', 'Project Meetings', 'Project Library', 'Project Schedule']);
    expect(tabs.filter((tab) => tab.getAttribute('aria-current')).map((tab) => tab.textContent)).toEqual(['Overview']);
    fireEvent.click(screen.getByTestId('project-tabs-more'));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Team', 'Contacts', 'Project Settings', 'Export Project Data']);
    unmount();
    shell('team');
    expect(screen.getByTestId('project-tabs-more').textContent).toContain('More: Team');
  });
});

describe('Saved views', () => {
  it('start calm, keep each page apart, and drop what older versions saved', () => {
    expect(UserWorkSpacePreferencesSchema.parse({})).toMatchObject({ viewMode: 'details', showStorage: false, hiddenColumns: [], workspaceView: {}, projectsView: {}, myWorkProjectsView: {}, myWorkOthersView: {}, othersSections: [], othersSectionAssignments: {} });
    expect(UserWorkSpacePreferencesSchema.parse({ sortBy: 'application', hiddenColumns: ['size', 'stage'], columnOrder: ['type'], showFolderCounts: false, workspaceView: { viewMode: 'tiles' }, projectsView: { viewMode: 'tiles', sortBy: 'owner', hiddenColumns: ['owner'] }, myWorkProjectsView: { viewMode: 'details', showDescription: true }, myWorkOthersView: { viewMode: 'tiles', sortBy: 'stage' } }))
      .toEqual({ viewMode: 'details', sortBy: 'name', sortDirection: 'asc', hiddenColumns: ['stage'], showStorage: false, columnWidths: {}, columnOrder: [], hideFolderCounts: false, expandedFolderKeys: [], workspaceView: { viewMode: 'tiles' }, projectsView: { viewMode: 'tiles' }, myWorkProjectsView: { viewMode: 'details', showDescription: true }, myWorkOthersView: { viewMode: 'tiles', sortBy: 'stage' }, othersSections: [], othersSectionAssignments: {} });
  });
});
