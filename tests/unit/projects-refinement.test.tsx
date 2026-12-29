// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  ConfirmDialog,
  DesignSystemProvider,
  MyWorkProjects,
  MyWorkSidebar,
  MyWorkSwitch,
  ProjectsBrowserView,
  StorageProviderBadge,
  WorkSpaceView,
  computeTrashRetention,
  sortProjects,
  sortTrashedProjects,
  validateNewFolderName,
  DEFAULT_FILE_VIEW,
  type ProjectBrowserItem,
  type ProjectFacts
} from '@cwos/ui';
import { PageNav } from '../../packages/ui/src/shell/PageNav';

afterEach(() => cleanup());

const wrap = (node: React.ReactNode) => <DesignSystemProvider>{node}</DesignSystemProvider>;

describe('Projects Refinement — Unit & Component Verification', () => {
  it('computes accurate Trash retention days and warning/danger tones without hardcoding 30 days', () => {
    const now = Date.parse('2026-12-28T12:00:00.000Z');
    const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString();

    const r30 = computeTrashRetention(daysAgo(0), null, now);
    expect(r30.label).toBe('30 days remaining');
    expect(r30.tone).toBe('neutral');

    const r15 = computeTrashRetention(daysAgo(15), null, now);
    expect(r15.label).toBe('15 days remaining');
    expect(r15.tone).toBe('neutral');

    const r6 = computeTrashRetention(daysAgo(24), null, now);
    expect(r6.label).toBe('6 days remaining');
    expect(r6.tone).toBe('warning');

    const r3 = computeTrashRetention(daysAgo(27), null, now);
    expect(r3.label).toBe('3 days remaining');
    expect(r3.tone).toBe('danger');

    const r1 = computeTrashRetention(daysAgo(29), null, now);
    expect(r1.label).toBe('1 day remaining');
    expect(r1.tone).toBe('danger');

    const lt24 = computeTrashRetention(new Date(now - (29 * 24 + 12) * 3600 * 1000).toISOString(), null, now);
    expect(lt24.label).toBe('Less than 24 hours remaining');
    expect(lt24.tone).toBe('danger');

    const expired = computeTrashRetention(daysAgo(31), null, now);
    expect(expired.remainingMs).toBe(0);
    expect(expired.tone).toBe('danger');
  });

  it('sorts Projects naturally (Project 1, Project 2, Project 10), by created/modified dates, and by storage', () => {
    const items: ProjectBrowserItem[] = [
      { id: 'p10', name: 'Project 10', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' },
      { id: 'p2', name: 'Project 2', createdAt: '2026-03-01T00:00:00Z', updatedAt: '2026-02-01T00:00:00Z' },
      { id: 'p1', name: 'Project 1', createdAt: '2026-02-01T00:00:00Z', updatedAt: '2026-04-01T00:00:00Z' }
    ];
    const facts = new Map<string, ProjectFacts>([
      ['p10', { storage: ['nas_smb'], changedAt: '2026-05-01T00:00:00Z' }],
      ['p2', { storage: ['google_drive'], changedAt: '2026-02-01T00:00:00Z' }],
      ['p1', { storage: ['local_fs'], changedAt: '2026-04-01T00:00:00Z' }]
    ]);

    expect(sortProjects(items, 'name', 'asc', facts).map((p) => p.name)).toEqual(['Project 1', 'Project 2', 'Project 10']);
    expect(sortProjects(items, 'name', 'desc', facts).map((p) => p.name)).toEqual(['Project 10', 'Project 2', 'Project 1']);
    expect(sortProjects(items, 'created_at', 'desc', facts).map((p) => p.id)).toEqual(['p2', 'p1', 'p10']);
    expect(sortProjects(items, 'modified_at', 'desc', facts).map((p) => p.id)).toEqual(['p10', 'p1', 'p2']);
    expect(sortProjects(items, 'storage', 'asc', facts).map((p) => p.id)).toEqual(['p2', 'p1', 'p10']); // Google Drive < Local Disk < NAS

    const trashed: ProjectBrowserItem[] = [
      { id: 't1', name: 'Beta', trashedAt: '2026-12-10T00:00:00Z' },
      { id: 't2', name: 'Alpha', trashedAt: '2026-12-25T00:00:00Z' }
    ];
    expect(sortTrashedProjects(trashed, 'name', 'asc').map((p) => p.name)).toEqual(['Alpha', 'Beta']);
    expect(sortTrashedProjects(trashed, 'remaining', 'asc', Date.parse('2026-12-28T00:00:00Z')).map((p) => p.id)).toEqual(['t1', 't2']);
  });

  it('ConfirmDialog renders red Confirm button, prevents double-click duplicate execution, and cancels safely', async () => {
    let resolveConfirm!: () => void;
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => { resolveConfirm = resolve; }));
    const onCancel = vi.fn();

    render(wrap(
      <ConfirmDialog
        open
        destructive
        title='Move "Courtyard House" to Trash?'
        consequence="This Project will remain in Trash for 30 days."
        confirmLabel="Move to Trash"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    ));

    const confirmBtn = screen.getByTestId('confirm-dialog-confirm');
    expect(confirmBtn.textContent).toBe('Confirm');
    expect(confirmBtn.className).toContain('ant-btn-dangerous');

    // Rapid double click executes once only
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    resolveConfirm();
    await waitFor(() => expect((confirmBtn as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('ProjectsBrowserView enforces toolbar order, removes Recent/Reset/Mine, orders Subsections after direct Projects, and removes hover Open', () => {
    const sections = [{ id: 's1', name: 'Homes', sortOrder: 0, rowRevision: 1 }];
    const subsections = [{ id: 'sub1', sectionId: 's1', name: 'Residential', sortOrder: 0, rowRevision: 1 }];
    const projects: ProjectBrowserItem[] = [
      { id: 'p1', name: 'Coastal Weekend House', sectionId: 's1', subsectionId: null, effectiveAccess: 'full', description: 'Light timber home' },
      { id: 'p2', name: 'Residential Project 01', sectionId: 's1', subsectionId: 'sub1', effectiveAccess: 'full' }
    ];
    const facts = new Map<string, ProjectFacts>([['p1', { storage: ['local_fs', 'nas_smb'] }]]);

    render(wrap(
      <ProjectsBrowserView
        projects={projects}
        sections={sections}
        subsections={subsections}
        facts={facts}
        view={{ showDescription: true, showStorage: true }}
        canCreateProject
        canManageHierarchy
        readOnlyOrg={false}
        recentProjectIds={['p1', 'p2']}
        switcher={<MyWorkSwitch value="Projects" onChange={() => undefined} />}
        onOpenNewProject={() => undefined}
        onOpenProject={() => undefined}
        onCreateSection={() => undefined}
        onChangeLifecycleFilter={() => undefined}
        onExportProjects={() => undefined}
      />
    ));

    // Recent Projects removed (§05)
    expect(screen.queryByTestId('recent-projects')).toBeNull();

    // Row 1 primary toolbar: + New Project alone on top-right
    const primaryToolbar = screen.getByRole('toolbar', { name: 'Projects tools' });
    const primaryButtons = Array.from(primaryToolbar.querySelectorAll('button'));
    expect(primaryButtons.map((b) => b.dataset.testid)).toEqual(['new-project-button']);

    // Row 2 left: Projects | Others | All + Archive icon immediately beside All (§02)
    const row2Left = document.querySelector('.cw-page-parts-left');
    expect(row2Left).not.toBeNull();
    expect(row2Left?.querySelector('[data-testid="mywork-switch"]')).not.toBeNull();
    expect(row2Left?.querySelector('[data-testid="projects-filter-archived"]')).not.toBeNull();

    // Row 2 secondary toolbar: + Add Section, View, Settings icon
    const secondaryToolbar = screen.getByRole('toolbar', { name: 'Projects secondary tools' });
    const secondaryButtons = Array.from(secondaryToolbar.querySelectorAll('button'));
    expect(secondaryButtons.map((b) => b.dataset.testid)).toEqual([
      'add-section-open',
      'projects-view',
      'projects-settings-btn'
    ]);

    // No hover Open button (§17)
    expect(screen.queryByRole('button', { name: 'Open Homes' })).toBeNull();

    // Direct Project renders BEFORE Subsection (§20) inside official Ant Design Nested Collapse
    expect(document.querySelector('.cw-sections-collapse.ant-collapse')).not.toBeNull();
    expect(document.querySelector('.cw-sections-collapse.ant-collapse .cw-subsections-collapse.ant-collapse')).not.toBeNull();
    // Universal rule: zero Section/Subsection decorative icons
    expect(document.querySelector('.cw-section-icon')).toBeNull();
    const rows = Array.from(document.querySelectorAll('[data-row]')).map((el) => el.getAttribute('data-row'));
    expect(rows).toEqual(['s1', 'p1', 'sub1', 'p2']);

    // Storage icons rendered (§09)
    expect(screen.getByTestId('project-storage-p1').textContent).toContain('Local Disk');
    expect(screen.getByTestId('project-storage-p1').textContent).toContain('NAS');

    // View dropdown omits Reset View, Projects I work on, Archived Projects (§06)
    fireEvent.click(screen.getByTestId('projects-view'));
    expect(screen.queryByTestId('reset-view')).toBeNull();
    expect(screen.queryByText('Projects I work on')).toBeNull();
    expect(screen.getByTestId('projects-sort-name')).toBeTruthy();
    expect(screen.getByTestId('projects-sort-created')).toBeTruthy();
    expect(screen.getByTestId('projects-sort-modified')).toBeTruthy();
    expect(screen.getByTestId('projects-sort-storage')).toBeTruthy();
  });

  it('ProjectsBrowserView Trash displays Trash icon, retention countdown, direct Restore, multi-select, and Trash View options', () => {
    const onRestore = vi.fn();
    const onPermDelete = vi.fn();
    const trashed: ProjectBrowserItem[] = [
      { id: 't1', name: 'Courtyard House', lifecycle: 'trashed', effectiveAccess: 'full', trashedAt: new Date(Date.now() - 8 * 86400000).toISOString() },
      { id: 't2', name: 'Hillside Retreat', lifecycle: 'trashed', effectiveAccess: 'full', trashedAt: new Date(Date.now() - 28 * 86400000).toISOString() }
    ];

    render(wrap(
      <ProjectsBrowserView
        projects={trashed}
        sections={[]}
        subsections={[]}
        lifecycleFilter="trashed"
        canCreateProject={false}
        canManageHierarchy={false}
        readOnlyOrg={false}
        onOpenProject={() => undefined}
        onChangeLifecycleFilter={() => undefined}
        onRestoreProject={onRestore}
        onPermanentlyDeleteProject={onPermDelete}
      />
    ));

    expect(screen.getByTestId('trash-count').textContent).toContain('2 Projects');
    expect(screen.getByTestId('trash-restore-t1')).toBeTruthy();
    expect(screen.getByTestId('trash-retention-t1').textContent).toMatch(/22 days remaining/);
    expect(screen.getByTestId('trash-retention-t2').textContent).toMatch(/2 days remaining/);

    fireEvent.click(screen.getByTestId('trash-select-all'));
    expect(screen.getByTestId('trash-restore-selected')).toBeTruthy();
    expect(screen.getByTestId('trash-delete-selected')).toBeTruthy();
  });

  it('PageNav renders no breadcrumbs or Up button and WorkSpaceView hides duplicate Project root without storage breadcrumbs', () => {
    const { container } = render(wrap(<PageNav onUp={() => undefined} trail={[{ label: 'Drawings' }]} />));
    expect(screen.queryByTestId('page-up')).toBeNull();
    expect(screen.queryByTestId('page-nav')).toBeNull();
    expect(container.textContent).toBe('');

    const rootEntry = {
      inclusionId: 'inc-root',
      sourceIdentityId: 'src-root',
      connectionId: 'conn-1',
      connectionDisplayName: 'Hill View Villa',
      providerKind: 'local_fs' as const,
      displayName: 'Hill View Villa',
      relativePath: '',
      parentRelativePath: null,
      isDirectory: true,
      isFolderRoot: true,
      availability: 'available' as const,
      hiddenFromSection: false,
      pinned: false,
      description: null,
      stage: null,
      progress: null,
      referenceNumber: null,
      detectedApplication: null,
      fileSizeBytes: null,
      lastModifiedAt: null,
      storageLocationLabel: 'D:\\Studio\\Projects\\Hill View Villa'
    };
    const childFolder = {
      ...rootEntry,
      inclusionId: 'inc-drawings',
      sourceIdentityId: 'src-drawings',
      displayName: 'Drawings',
      relativePath: 'Drawings',
      parentRelativePath: '',
      isFolderRoot: false
    };

    render(wrap(
      <WorkSpaceView
        area="project"
        projectId="proj-1"
        projectName="Hill View Villa"
        effectiveAccess="full"
        orgLifecycle="active"
        projectLifecycle="active"
        isOffline={false}
        hasDesktopCompanion
        entries={[rootEntry, childFolder]}
        connections={[{
          connectionId: 'conn-1',
          providerKind: 'local_fs',
          displayName: 'Hill View Villa',
          state: 'connected',
          isFolderRoot: true,
          disconnectedAt: null,
          entryCount: 2,
          storageLocationLabel: 'D:\\Studio\\Projects\\Hill View Villa'
        }]}
        approvedStages={[]}
        preferences={DEFAULT_FILE_VIEW}
        temporaryDashboardFilter={null}
        includeHidden={false}
        clipboardItem={null}
        onUpdatePreferences={() => undefined}
        onClearDashboardFilter={() => undefined}
        onToggleIncludeHidden={() => undefined}
        onAddFiles={() => undefined}
        onAddFolder={() => undefined}
        onCreateFolder={async () => undefined}
        onOpenFile={async () => undefined}
        onShowInFolder={async () => undefined}
        onRenameEntry={async () => undefined}
        onDeleteFromStorage={async () => undefined}
        onSetClipboard={() => undefined}
        onPasteIntoFolder={async () => true}
        onTransferFile={async () => undefined}
        onFilesChanged={async () => undefined}
        onSetVisibility={async () => undefined}
        onRemoveInclusion={async () => undefined}
        onRestoreInclusion={async () => undefined}
        onTogglePin={async () => undefined}
        onDisconnectConnection={async () => undefined}
        onReconnectConnection={async () => undefined}
        onLocateEntry={async () => undefined}
        onUpdateMetadata={async () => undefined}
        onUpdateMany={async () => []}
      />
    ));

    // Redundant root folder row hidden (§23); Drawings is directly shown
    expect(screen.queryByTestId('ws-folder-heading-conn-1::')).toBeNull();
    expect(screen.getByTestId('ws-folder-heading-conn-1::Drawings')).toBeTruthy();
    // Universal breadcrumb removal: no visible storage breadcrumb bar or page-nav
    expect(screen.queryByTestId('ws-storage-breadcrumbs')).toBeNull();
    expect(screen.queryByTestId('page-nav')).toBeNull();
    expect(screen.queryByTestId('page-up')).toBeNull();
  });

  it('Pinned items have no permanent three-dot menu button while preserving accessible Unpin', () => {
    render(wrap(
      <MyWorkSidebar
        rail={false}
        active="my_work"
        onNavigate={() => undefined}
        quickAccessPins={[{ id: 'pin-1', targetKind: 'project', targetId: 'p1', projectId: 'p1', label: 'Courtyard House' }]}
        onUnpinQuickAccessItem={() => undefined}
      />
    ));

    expect(screen.queryByTestId('quick-access-menu-btn-p1')).toBeNull();
    expect(screen.getByTestId('quick-access-unpin-btn-p1')).toBeTruthy();
  });

  it('StorageProviderBadge and folder name validator behave accurately', () => {
    render(wrap(<StorageProviderBadge kind="nas_smb" />));
    expect(screen.getByText('NAS')).toBeTruthy();
    expect(validateNewFolderName('Design Development')).toBeNull();
    expect(validateNewFolderName('Bad/Name')).toBeTruthy();
    expect(validateNewFolderName('Trailing.')).toBeTruthy();
  });

  it('MyWorkProjects supports independent List/Gallery, Description, Storage, and sorting without Changed today labels', () => {
    const onChangeView = vi.fn();
    const projects: ProjectBrowserItem[] = [
      { id: 'p2', name: 'Project 2', description: 'Second timber build', lifecycle: 'active' },
      { id: 'p10', name: 'Project 10', description: 'Tenth pavilion', lifecycle: 'active' },
      { id: 'p1', name: 'Project 1', description: 'First courtyard', lifecycle: 'active' }
    ];
    const facts = new Map<string, ProjectFacts>([
      ['p1', { storage: ['local_fs'], changedAt: new Date().toISOString() }],
      ['p2', { storage: ['nas_smb'], changedAt: new Date().toISOString() }],
      ['p10', { storage: ['google_drive'], changedAt: new Date().toISOString() }]
    ]);

    const { rerender } = render(wrap(
      <MyWorkProjects
        projects={projects}
        loadState="ready"
        facts={facts}
        view={{ viewMode: 'tiles', showDescription: true, showStorage: true, sortBy: 'name', sortDirection: 'asc' }}
        onChangeView={onChangeView}
        onOpen={vi.fn()}
        onShowAll={vi.fn()}
      />
    ));

    // Gallery mode active, no "Changed today" / Date Modified text
    expect(screen.getByTestId('mywork-projects-gallery')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Changed today|Modified/);
    expect(screen.getByTestId('mywork-project-desc-p1').textContent).toBe('First courtyard');
    expect(screen.getByTestId('mywork-project-storage-p1').textContent).toContain('Local Disk');

    // Natural sort order: Project 1, Project 2, Project 10
    const galleryOrder = Array.from(document.querySelectorAll('[data-testid^="mywork-project-p"]')).map((el) => el.getAttribute('data-testid'));
    expect(galleryOrder).toEqual(['mywork-project-p1', 'mywork-project-p2', 'mywork-project-p10']);

    // Open Projects View dropdown and switch to List
    fireEvent.click(screen.getByTestId('mywork-projects-view'));
    expect(screen.queryByTestId('reset-view')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /List/i }));
    expect(onChangeView).toHaveBeenCalledWith({ viewMode: 'details' });

    // Re-render in List mode and verify list rows render cleanly
    rerender(wrap(
      <MyWorkProjects
        projects={projects}
        loadState="ready"
        facts={facts}
        view={{ viewMode: 'details', showDescription: true, showStorage: true, sortBy: 'name', sortDirection: 'desc' }}
        onChangeView={onChangeView}
        onOpen={vi.fn()}
        onShowAll={vi.fn()}
      />
    ));
    expect(screen.getByTestId('mywork-projects-list')).toBeTruthy();
    const listOrder = Array.from(document.querySelectorAll('[data-testid^="mywork-project-p"]')).map((el) => el.getAttribute('data-testid'));
    expect(listOrder).toEqual(['mywork-project-p10', 'mywork-project-p2', 'mywork-project-p1']);
  });
});
