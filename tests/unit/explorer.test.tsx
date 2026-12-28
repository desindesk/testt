// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileTypeOf, sortWorkSpaceFiles } from '@cwos/domain';
import { DEFAULT_FILE_VIEW, folderTrail, forgetPlaces, WorkSpaceView, type WorkSpaceConnectionSummary, type WorkSpaceEntryItem, type WorkSpaceViewProps } from '@cwos/ui';
import { listAllSourceEntries } from '../../apps/web/src/api/sourceEntries';
import { pathOfRoute, routeOfPath } from '../../apps/web/src/routes';

afterEach(() => { cleanup(); forgetPlaces(); });

const root: WorkSpaceConnectionSummary = { connectionId: 'c1', providerKind: 'local_fs', displayName: 'Villa', state: 'connected', entryCount: 1, isFolderRoot: true, disconnectedAt: null };
const entry = (path: string, extra: Partial<WorkSpaceEntryItem> = {}): WorkSpaceEntryItem => ({
  inclusionId: `id:${path}`, sourceIdentityId: `s:${path}`, overlappingInclusionIds: [], connectionId: 'c1', connectionDisplayName: 'Villa', providerKind: 'local_fs', relativePath: path,
  parentRelativePath: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '', isDirectory: !path.includes('.'), isFolderRoot: path === '', displayName: path.split('/').pop() || 'Villa', availability: 'available', hiddenFromSection: false,
  detectedApplication: '', fileSizeBytes: null, description: null, stage: null, progress: null, referenceNumber: null, rowRevision: 1, fieldRevisions: {}, lastModifiedAt: '2026-12-22T16:02:00Z', storageLocationLabel: `Villa/${path}`, pinned: false, ...extra
});
const prefs = DEFAULT_FILE_VIEW;
const show = (props: Partial<WorkSpaceViewProps>) => {
  const nothing = async () => undefined;
  const all = {
    projectId: 'p1', projectName: 'Villa', effectiveAccess: 'edit', orgLifecycle: 'active', projectLifecycle: 'active', isOffline: false, hasDesktopCompanion: true, connections: [root], entries: [], approvedStages: [], preferences: prefs,
    temporaryDashboardFilter: null, includeHidden: false, clipboardItem: null, onUpdatePreferences: vi.fn(), onClearDashboardFilter: vi.fn(), onToggleIncludeHidden: vi.fn(), onAddFiles: vi.fn(), onAddFolder: vi.fn(), onCreateFolder: nothing, onOpenFile: vi.fn(nothing),
    onShowInFolder: nothing, onRenameEntry: nothing, onDeleteFromStorage: nothing, onSetClipboard: vi.fn(), onPasteIntoFolder: vi.fn(nothing), onTransferFile: nothing, onFilesChanged: nothing, onSetVisibility: nothing, onRemoveInclusion: nothing, onTogglePin: nothing,
    onDisconnectConnection: nothing, onReconnectConnection: nothing, onLocateEntry: nothing, onUpdateMetadata: nothing, onUpdateMany: async () => [], onOpenFolder: vi.fn(), ...props
  } as WorkSpaceViewProps;
  return { ...render(<WorkSpaceView {...all} />), all };
};
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-row]')].map((row) => row.dataset.row);

describe('Folders of a Project', () => {
  const entries = ['', 'A', 'A/Plans', 'A/Plans/One.dwg', 'B', 'B/Plans', 'B/Plans/Two.dwg', 'B/Three.pdf'].map((path) => entry(path));

  it('keeps folders of the same name under different parents apart and hides duplicate Project root (§23)', () => {
    show({ entries });
    expect(rows()).toEqual(['id:A', 'id:A/Plans', 'id:A/Plans/One.dwg', 'id:B', 'id:B/Plans', 'id:B/Plans/Two.dwg', 'id:B/Three.pdf']);
    expect(screen.getAllByText('Plans')).toHaveLength(2);
    expect(folderTrail(entries, [root], 'id:B/Plans').map((step) => step.name)).toEqual(['Villa', 'B', 'Plans']);
    expect(folderTrail(entries, [root], 'gone')).toEqual([]);
  });

  it('folds one folder without touching what other Projects have folded', () => {
    const { all } = show({ entries, preferences: { ...prefs, expandedFolderKeys: ['other::', 'other::X'] } });
    expect(rows()).toHaveLength(7);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse A' }));
    const next = vi.mocked(all.onUpdatePreferences).mock.calls[0]![0].expandedFolderKeys;
    expect(next).toEqual(['other::', 'other::X', 'c1::', 'c1::A/Plans', 'c1::B', 'c1::B/Plans']);
  });

  it('shows one folder at a time as tiles, with its description, Stage and Progress and never the date', () => {
    const files = [...entries, entry('B/Four.pdf', { description: 'Issued', stage: 'Tender', progress: 'Complete' })];
    const { all, unmount } = show({ entries: files, preferences: { ...prefs, viewMode: 'tiles' } });
    // The one folder of the Project is opened at once.
    expect(rows()).toEqual(['id:A', 'id:B']);
    fireEvent.doubleClick(document.querySelector('[data-row="id:B"]')!);
    expect(all.onOpenFolder).toHaveBeenCalledWith('id:B');
    unmount();
    show({ entries: files, folderId: 'id:B', preferences: { ...prefs, viewMode: 'tiles' } });
    expect(rows()).toEqual(['id:B/Plans', 'id:B/Four.pdf', 'id:B/Three.pdf']);
    const tile = document.querySelector('[data-row="id:B/Four.pdf"]')!;
    for (const text of ['Issued', 'Tender', 'Complete']) expect(tile.textContent).toContain(text);
    expect(document.body.textContent).not.toMatch(/2026|Modified/);
  });

  it('opens with a double click or Enter and only chooses with one click', () => {
    const { all } = show({ entries });
    const row = document.querySelector<HTMLElement>('[data-row="id:B/Three.pdf"]')!;
    fireEvent.click(row);
    expect(row.getAttribute('aria-selected')).toBe('true');
    expect(all.onOpenFile).not.toHaveBeenCalled();
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(all.onOpenFile).toHaveBeenCalledTimes(1);
  });

  it('says that storage cannot be reached and keeps the list', () => {
    show({ entries, connections: [{ ...root, state: 'unavailable' }] });
    expect(screen.getByTestId('ws-storage-warning').textContent).toContain('“Villa” cannot be reached now');
    expect(rows()).toHaveLength(7);
  });

  it('tells apart no connection, a failed load and an empty Project', () => {
    const { unmount } = show({ entries: [], connections: [], notLoadedOffline: true, isOffline: true });
    expect(screen.getByText('These files are not available offline yet')).toBeTruthy();
    unmount();
    const failed = show({ entries: [], connections: [], actionError: 'The server did not answer' });
    expect(screen.getByText('The files could not be loaded')).toBeTruthy();
    expect(screen.queryByTestId('ws-empty-state')).toBeNull();
    failed.unmount();
    show({ entries: [], connections: [] });
    expect(screen.getByTestId('ws-empty-state')).toBeTruthy();
  });

  it('pastes into the open folder, and never for a person who can only view', () => {
    const clipboardItem = { intent: 'copy' as const, sourceIdentityId: 's:B/Three.pdf', connectionId: 'c1', displayName: 'Three.pdf' };
    const first = show({ entries, folderId: 'id:A/Plans', clipboardItem });
    fireEvent.keyDown(document.querySelector('[data-row="id:A/Plans/One.dwg"]')!, { key: 'v', ctrlKey: true });
    expect(first.all.onPasteIntoFolder).toHaveBeenCalledWith(expect.objectContaining({ inclusionId: 'id:A/Plans' }));
    first.unmount();
    const second = show({ entries, folderId: 'id:A/Plans', clipboardItem, effectiveAccess: 'view' });
    fireEvent.keyDown(document.querySelector('[data-row="id:A/Plans/One.dwg"]')!, { key: 'v', ctrlKey: true });
    expect(second.all.onPasteIntoFolder).not.toHaveBeenCalled();
  });

  it('keeps the name in sight twelve folders deep', () => {
    const path = Array.from({ length: 12 }, (_, i) => `L${i}`);
    show({ entries: [entry(''), ...path.map((_, i) => entry(path.slice(0, i + 1).join('/'))), entry(`${path.join('/')}/Deep.dwg`)] });
    const pad = parseFloat(document.querySelector<HTMLElement>('[data-row$="Deep.dwg"] .cw-ws-name')!.style.paddingInlineStart);
    expect(pad).toBeLessThan(212 * 0.65);
  });

  it('draws a small part of ten thousand files and says how many there are', () => {
    const many = [entry(''), ...Array.from({ length: 10_000 }, (_, i) => entry(`File ${i}.dwg`))];
    show({ entries: many });
    expect(rows().length).toBeLessThan(200);
    expect(screen.getByRole('treegrid').getAttribute('aria-rowcount')).toBe('10001');
    expect(rows().slice(0, 3)).toEqual(['id:File 0.dwg', 'id:File 1.dwg', 'id:File 2.dwg']);
  });
});

describe('Order of files', () => {
  const files = [{ name: 'Plan 10.dwg', progress: 'Not Started' as const }, { name: 'Plan 2.pdf', progress: null }, { name: 'plan 1.dwg', progress: 'Complete' as const }];
  const names = (...order: Parameters<typeof sortWorkSpaceFiles> extends [unknown, ...infer Rest] ? Rest : never) => sortWorkSpaceFiles(files, ...order).map((file) => file.name);
  it('counts as people do, turns round, and keeps files without a value last both ways', () => {
    expect(names('name')).toEqual(['plan 1.dwg', 'Plan 2.pdf', 'Plan 10.dwg']);
    expect(names('name', 'desc')).toEqual(['Plan 10.dwg', 'Plan 2.pdf', 'plan 1.dwg']);
    expect(names('progress')).toEqual(['Plan 10.dwg', 'plan 1.dwg', 'Plan 2.pdf']);
    expect(names('progress', 'desc')).toEqual(['plan 1.dwg', 'Plan 10.dwg', 'Plan 2.pdf']);
  });
  it('reads the type from the name', () => {
    expect(['a.dwg', 'archive.tar.gz', '.hidden', 'none', 'dot.'].map(fileTypeOf)).toEqual(['DWG', 'GZ', '', '', '']);
  });
});

describe('The address of a folder', () => {
  const [p, f] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  it('leads back to the same folder and holds no name', () => {
    for (const path of ['/workspace', '/workspace/others', `/workspace/others?folder=${f}`, `/workspace/others/${f}`, `/projects?folder=${f}`, `/projects/${p}/work-space?folder=${f}`]) expect(pathOfRoute(routeOfPath(path)!)).toBe(path);
    // Older links have the file or folder right after /workspace. It opens in Others.
    expect([`/workspace?folder=${f}`, `/workspace/${f}`].map((path) => pathOfRoute(routeOfPath(path)!))).toEqual([`/workspace/others?folder=${f}`, `/workspace/others/${f}`]);
    // A link from before the AI & Search window still opens its page.
    expect(pathOfRoute(routeOfPath(`/projects/${p}/work-space?folder=${f}&ask`)!)).toBe(`/projects/${p}/work-space?folder=${f}`);
    expect(pathOfRoute(routeOfPath(`/projects/${p}/work-space?folder=../../etc`)!)).toBe(`/projects/${p}/work-space`);
    expect(pathOfRoute(routeOfPath(`/projects/${p}/notes?folder=${f}`)!)).toBe(`/projects/${p}/notes`);
    expect(routeOfPath('/my-work/my_projects')).toEqual({ view: 'projects_browser' });
  });
});

describe('Files from the desktop app', () => {
  it('asks for the next part until every file is there, once each', async () => {
    const all = Array.from({ length: 1_203 }, (_, i) => ({ primaryInclusionId: `f${i}` }));
    const listSourceEntries = vi.fn(async ({ offset = 0, limit = 200 }: { offset?: number; limit?: number }) => ({ entries: all.slice(offset, offset + limit), totalCount: all.length, nextOffset: offset + limit < all.length ? offset + limit : null }));
    const { entries } = await listAllSourceEntries({ listSourceEntries } as never, { contextId: 'p', sectionScope: 'work_space' });
    expect(entries).toHaveLength(1_203);
    expect(new Set(entries.map((e) => e.primaryInclusionId)).size).toBe(1_203);
    expect(listSourceEntries).toHaveBeenCalledTimes(3);
  });
});
