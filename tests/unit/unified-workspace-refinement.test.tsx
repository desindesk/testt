// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  AddFilesPopover,
  ApplicationBadge,
  DEFAULT_FILE_VIEW,
  DesignSystemProvider,
  ProjectLocationFields,
  RecordToolsProvider,
  StorageCardSelector,
  WorkSpaceView,
  canAddOthersSubsection,
  createOthersSection,
  getOthersSectionDepth,
  removeOthersSectionSafely,
  type StorageOverviewData,
  type WorkSpaceEntryItem
} from '@cwos/ui';

afterEach(() => cleanup());

const wrap = (node: React.ReactNode) => <DesignSystemProvider>{node}</DesignSystemProvider>;

const SAMPLE_OVERVIEW: StorageOverviewData = {
  localDisk: { state: 'connected' },
  recentFolders: [
    { locationId: 'loc-1', provider: 'local_disk', name: 'Projects', path: 'D:\\Studio\\Projects', state: 'connected' }
  ],
  connections: [
    { locationId: 'nas-1', provider: 'nas', name: 'Studio NAS', path: '\\\\studio-nas\\projects', state: 'connected' },
    { locationId: 'od-1', provider: 'onedrive', name: 'OneDrive', path: 'C:\\Users\\Mira\\OneDrive', state: 'connected' },
    { locationId: 'dbx-down', provider: 'dropbox', name: 'Offline Dropbox', path: 'C:\\Users\\Mira\\Dropbox', state: 'unavailable' }
  ]
};

describe('CWOS Unified Workspace Refinement (§03–§20)', () => {
  it('StorageCardSelector renders real Local Disk, connected NAS & Cloud cards, disables unavailable ones, and clears destination on change', () => {
    const onChange = vi.fn();
    render(wrap(
      <StorageCardSelector
        overview={SAMPLE_OVERVIEW}
        value="local_disk"
        onChange={onChange}
      />
    ));

    expect(screen.getByTestId('storage-card-local_disk').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('storage-card-nas-1').textContent).toContain('Studio NAS');
    expect(screen.getByTestId('storage-card-od-1').textContent).toContain('OneDrive');
    expect((screen.getByTestId('storage-card-dbx-down') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByTestId('storage-card-nas-1'));
    expect(onChange).toHaveBeenCalledWith('nas-1');
  });

  it('ProjectLocationFields uses StorageCardSelector in both Project folder and Use existing folder modes and clears incompatible folder', () => {
    const onChange = vi.fn();
    const { rerender } = render(wrap(
      <ProjectLocationFields
        overview={SAMPLE_OVERVIEW}
        value={{ mode: 'create_new', storage: 'local_disk', folder: SAMPLE_OVERVIEW.recentFolders[0]! }}
        projectName="Hill View Villa"
        nameField={<input aria-label="Project name" value="Hill View Villa" readOnly />}
        busy={false}
        onChange={onChange}
        onChooseFolder={vi.fn()}
      />
    ));

    expect(screen.getByTestId('new-project-storage')).toBeTruthy();
    expect(screen.getByTestId('storage-card-local_disk').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('storage-card-nas-1'));
    expect(onChange).toHaveBeenCalledWith({ mode: 'create_new', storage: 'nas-1', folder: null });

    rerender(wrap(
      <ProjectLocationFields
        overview={SAMPLE_OVERVIEW}
        value={{ mode: 'use_existing', storage: 'local_disk', folder: null }}
        projectName=""
        busy={false}
        onChange={onChange}
        onChooseFolder={vi.fn()}
      />
    ));
    expect(screen.getByText('Existing Project folder destination')).toBeTruthy();
    expect(screen.getByTestId('storage-card-local_disk')).toBeTruthy();
  });

  it('AddFilesPopover keeps Add disabled until Browse stages a selection, clears selection on storage switch, and commits only on Add', async () => {
    const commit = vi.fn(async () => undefined);
    const onBrowse = vi.fn(async () => ({
      locationLabel: 'Floor Plan.dwg',
      count: 1,
      commit
    }));
    const onClose = vi.fn();

    render(wrap(
      <AddFilesPopover
        open
        onClose={onClose}
        storageOverview={SAMPLE_OVERVIEW}
        hasDesktopCompanion
        isOffline={false}
        onBrowse={onBrowse}
      />
    ));

    const addBtn = screen.getByTestId('add-popover-confirm') as HTMLButtonElement;
    expect(addBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('add-browse-btn'));
    await waitFor(() => expect((screen.getByTestId('add-location-input') as HTMLInputElement).value).toBe('Floor Plan.dwg'));
    expect(commit).not.toHaveBeenCalled();
    expect(addBtn.disabled).toBe(false);

    // Changing storage clears the staged destination and disables Add again (§06)
    fireEvent.click(screen.getByTestId('storage-card-nas-1'));
    expect((screen.getByTestId('add-location-input') as HTMLInputElement).value).toBe('');
    expect(addBtn.disabled).toBe(true);

    // Re-browse on NAS and click Add -> commits once and closes
    fireEvent.click(screen.getByTestId('add-browse-btn'));
    await waitFor(() => expect(addBtn.disabled).toBe(false));
    fireEvent.click(addBtn);
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Others Sections enforce 3-level depth limit and promote direct items & child Subsections safely on removal (§11, §12)', () => {
    const s1 = createOthersSection([], 'References', null)!;
    expect(getOthersSectionDepth(s1.sections, s1.created.id)).toBe(1);
    const s2 = createOthersSection(s1.sections, 'Materials', s1.created.id)!;
    expect(getOthersSectionDepth(s2.sections, s2.created.id)).toBe(2);
    const s3 = createOthersSection(s2.sections, 'Stone', s2.created.id)!;
    expect(getOthersSectionDepth(s3.sections, s3.created.id)).toBe(3);
    // Level 4 blocked
    expect(canAddOthersSubsection(s3.sections, s3.created.id)).toBe(false);
    expect(createOthersSection(s3.sections, 'Granite', s3.created.id)).toBeNull();

    // Remove Level 2 ("Materials") -> promotes its file and Level 3 ("Stone") to Level 1 ("References")
    const assignments = { 'file-1': s2.created.id, 'file-2': s3.created.id };
    const afterRemove = removeOthersSectionSafely(s3.sections, assignments, s2.created.id);
    expect(afterRemove.sections.map((s) => s.name)).toEqual(['References', 'Stone']);
    expect(afterRemove.sections.find((s) => s.name === 'Stone')!.parentId).toBe(s1.created.id);
    expect(afterRemove.assignments['file-1']).toBe(s1.created.id);
    expect(afterRemove.assignments['file-2']).toBe(s3.created.id);
  });

  it('ApplicationBadge renders logo + name for known apps and honest empty state for unknown files (§14)', () => {
    const { rerender } = render(wrap(<ApplicationBadge application="AutoCAD" testId="app-1" />));
    expect(screen.getByTestId('app-1').textContent).toContain('AutoCAD');
    expect(screen.getByTestId('app-1').querySelector('.cw-app-logo')).not.toBeNull();

    rerender(wrap(<ApplicationBadge application="Autodesk Revit" testId="app-1" />));
    expect(screen.getByTestId('app-1').textContent).toContain('Revit');

    rerender(wrap(<ApplicationBadge application="Other File" testId="app-1" />));
    expect(screen.getByTestId('app-1').textContent).toContain('—');
  });

  it('Project Files context menu enforces Find related immediately below Open, Show Source Location, and exact §20 order', () => {
    const findRelated = vi.fn();
    const entry: WorkSpaceEntryItem = {
      inclusionId: 'inc-1',
      sourceIdentityId: 'src-1',
      overlappingInclusionIds: [],
      connectionId: 'c1',
      connectionDisplayName: 'Hill View Villa',
      providerKind: 'local_fs',
      relativePath: 'Drawings/Plan.dwg',
      parentRelativePath: 'Drawings',
      isDirectory: false,
      isFolderRoot: false,
      displayName: 'Plan.dwg',
      availability: 'available',
      hiddenFromSection: false,
      detectedApplication: 'AutoCAD',
      fileSizeBytes: 1024,
      description: 'Ground floor',
      stage: 'Concept',
      progress: 'In Progress',
      referenceNumber: 'A-001',
      rowRevision: 1,
      fieldRevisions: {},
      lastModifiedAt: null,
      storageLocationLabel: 'D:\\Studio\\Hill View Villa\\Drawings\\Plan.dwg',
      pinned: false,
      syncState: 'server_accepted'
    };

    render(wrap(
      <RecordToolsProvider value={{ findRelated }}>
        <WorkSpaceView
          area="project"
          projectId="p1"
          projectName="Hill View Villa"
          effectiveAccess="full"
          orgLifecycle="active"
          projectLifecycle="active"
          isOffline={false}
          hasDesktopCompanion
          entries={[entry]}
          connections={[{ connectionId: 'c1', providerKind: 'local_fs', displayName: 'Hill View Villa', state: 'connected', entryCount: 1, isFolderRoot: true, disconnectedAt: null }]}
          approvedStages={[]}
          preferences={DEFAULT_FILE_VIEW}
          temporaryDashboardFilter={null}
          includeHidden={false}
          clipboardItem={null}
          onUpdatePreferences={vi.fn()}
          onClearDashboardFilter={vi.fn()}
          onToggleIncludeHidden={vi.fn()}
          onAddFiles={vi.fn()}
          onAddFolder={vi.fn()}
          onCreateFolder={vi.fn(async () => undefined)}
          onOpenFile={vi.fn(async () => undefined)}
          onShowInFolder={vi.fn(async () => undefined)}
          onRenameEntry={vi.fn(async () => undefined)}
          onDeleteFromStorage={vi.fn(async () => undefined)}
          onSetClipboard={vi.fn()}
          onPasteIntoFolder={vi.fn(async () => true)}
          onTransferFile={vi.fn(async () => undefined)}
          onFilesChanged={vi.fn(async () => undefined)}
          onSetVisibility={vi.fn(async () => undefined)}
          onRemoveInclusion={vi.fn(async () => undefined)}
          onRestoreInclusion={vi.fn(async () => undefined)}
          onTogglePin={vi.fn(async () => undefined)}
          onDisconnectConnection={vi.fn(async () => undefined)}
          onReconnectConnection={vi.fn(async () => undefined)}
          onLocateEntry={vi.fn(async () => undefined)}
          onUpdateMetadata={vi.fn(async () => undefined)}
          onUpdateMany={vi.fn(async () => [])}
          onCopyLink={vi.fn()}
          onAddToProjects={vi.fn()}
          onAddToBoard={vi.fn()}
        />
      </RecordToolsProvider>
    ));

    // Verify 6 data columns + Actions in exact order (§13)
    expect([...document.querySelectorAll('[role="columnheader"]')].map((h) => h.textContent)).toEqual([
      'Name', 'Description', 'Stage', 'Progress', 'Application', 'Reference No.', 'Actions'
    ]);
    expect(screen.getByTestId('ws-cell-app-inc-1').textContent).toContain('AutoCAD');
    expect(screen.getByTestId('ws-cell-ref-inc-1').textContent).toBe('A-001');

    // Open full context menu and verify exact §20 order & removals
    fireEvent.contextMenu(document.querySelector('[data-row="inc-1"]')!, { clientX: 20, clientY: 20 });
    fireEvent.click(screen.getByText('More…'));
    const labels = screen.getAllByRole('menuitem').map((item) =>
      item.querySelector('.ant-menu-title-content')?.textContent?.replace(/(Enter|Space|F2|Del|Ctrl\+.*)$/, '') ?? ''
    );
    expect(labels).toEqual([
      'Open',
      'Find related',
      'File Details',
      'Pin',
      'Copy Link',
      'Rename',
      'Set Stage…',
      'Remove from Project',
      'Show Source Location',
      'Add to other Projects…',
      'Add to Board',
      'Move to…',
      'Copy to…',
      'Cut',
      'Copy',
      'Hide for everyone',
      'Delete from Storage…'
    ]);
  });
});
