// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  AskSearchComposer,
  clearUndoHistory,
  DesignSystemProvider,
  getSubsectionDepth,
  getUndoCount,
  HomeHub,
  MAX_SECTION_DEPTH,
  PageHead,
  ProjectsBrowserView,
  showToast,
  StorageConnectionsPanel,
  ToastHost,
  type ProjectBrowserItem,
  type ProjectSectionModel,
  type ProjectSubsectionModel
} from '@cwos/ui';

function wrap(node: React.ReactNode) {
  return <DesignSystemProvider appearance="light">{node}</DesignSystemProvider>;
}

describe('CWOS Home, Projects, Sections (3-level), Storage, Undo & Universal Header Refinement', () => {
  beforeEach(() => {
    clearUndoHistory();
  });

  afterEach(() => {
    clearUndoHistory();
    cleanup();
  });

  it('§01 Home Page Notification Button displays unread badge only when > 0 and opens existing notification system', () => {
    const onOpenNotifications = vi.fn();
    const { rerender } = render(
      wrap(
        <HomeHub
          role="owner"
          orgName="Northlight Studio"
          orgLifecycle="active"
          userDisplayName="Aarav"
          unreadNotifications={3}
          notificationsOpen={false}
          onOpenNotifications={onOpenNotifications}
          onNavigate={() => undefined}
          onSubmit={() => undefined}
        />
      )
    );

    const bell = screen.getByTestId('home-notifications-btn');
    expect(bell).toBeTruthy();
    expect(bell.getAttribute('aria-label')).toContain('3 unread');
    expect(screen.getByTestId('home-notifications-badge')).toBeTruthy();

    fireEvent.click(bell);
    expect(onOpenNotifications).toHaveBeenCalledTimes(1);

    rerender(
      wrap(
        <HomeHub
          role="owner"
          orgName="Northlight Studio"
          orgLifecycle="active"
          userDisplayName="Aarav"
          unreadNotifications={0}
          notificationsOpen={false}
          onOpenNotifications={onOpenNotifications}
          onNavigate={() => undefined}
          onSubmit={() => undefined}
        />
      )
    );
    expect(screen.queryByTestId('home-notifications-badge')).toBeNull();
    expect(screen.getByTestId('home-notifications-btn').getAttribute('aria-label')).toBe('Notifications');
  });

  it('§02 AI Send button uses circular upward arrow across home & bottom, disables on empty, enables on input, and restores failed prompt', () => {
    const onSubmit = vi.fn();
    for (const variant of ['home', 'bottom'] as const) {
      cleanup();
      render(wrap(<AskSearchComposer variant={variant} draftKey={`test-${variant}`} onSubmit={onSubmit} />));
      const sendBtn = screen.getByTestId('ask-search-send-btn') as HTMLButtonElement;
      expect(sendBtn.disabled).toBe(true);
      expect(sendBtn.className).toContain('ant-btn-circle');
      expect(sendBtn.querySelector('.anticon-arrow-up')).not.toBeNull();
      expect(sendBtn.querySelector('.anticon-arrow-right')).toBeNull();

      const input = screen.getByRole('textbox') as HTMLTextAreaElement;
      fireEvent.change(input, { target: { value: 'List active drawings' } });
      expect(sendBtn.disabled).toBe(false);

      fireEvent.click(sendBtn);
      expect(onSubmit).toHaveBeenCalledWith('List active drawings', expect.objectContaining({ text: 'List active drawings' }));
      expect(input.value).toBe('');

      // Simulate failed AI request restoring prompt text into empty composer
      act(() => {
        window.dispatchEvent(
          new CustomEvent('cwos:restore-composer-draft', {
            detail: { draftKey: `test-${variant}`, text: 'List active drawings' }
          })
        );
      });
      expect(input.value).toBe('List active drawings');
      expect(sendBtn.disabled).toBe(false);
    }
  });

  it('§03–§11 enforces 3-level Section hierarchy, removes decorative icons/Edit Project Info/breadcrumbs/Date Modified, and applies Manage Sections & Manage Storages', () => {
    const sections: ProjectSectionModel[] = [{ id: 'sec-1', name: 'Architecture', sortOrder: 0, rowRevision: 1 }];
    const subsections: ProjectSubsectionModel[] = [
      { id: 'sub-2', sectionId: 'sec-1', parentSubsectionId: null, name: 'Residential', sortOrder: 0, rowRevision: 1 },
      { id: 'sub-3', sectionId: 'sec-1', parentSubsectionId: 'sub-2', name: 'Interiors', sortOrder: 0, rowRevision: 1 }
    ];
    const projects: ProjectBrowserItem[] = [
      { id: 'p-sec', name: 'Masterplan', sectionId: 'sec-1', subsectionId: null, effectiveAccess: 'full' },
      { id: 'p-sub2', name: 'Courtyard House', sectionId: 'sec-1', subsectionId: 'sub-2', effectiveAccess: 'full' },
      { id: 'p-sub3', name: 'Kitchen Fitout', sectionId: 'sec-1', subsectionId: 'sub-3', effectiveAccess: 'full' }
    ];

    expect(MAX_SECTION_DEPTH).toBe(3);
    expect(getSubsectionDepth(subsections[0]!, subsections)).toBe(2);
    expect(getSubsectionDepth(subsections[1]!, subsections)).toBe(3);

    const onCreateSection = vi.fn();
    const onCreateSubsection = vi.fn();
    const onOpenStorage = vi.fn();

    const baseProps = {
      projects,
      sections,
      subsections,
      switcher: <div data-testid="mock-switcher">Projects | Others | All</div>,
      canCreateProject: true,
      canManageHierarchy: true,
      readOnlyOrg: false,
      onOpenNewProject: () => undefined,
      onOpenProject: () => undefined,
      onOpenStorageConnections: onOpenStorage,
      onChangeLifecycleFilter: () => undefined,
      onExportProjects: () => undefined,
      onCreateSection,
      onCreateSubsection,
      onEditProjectInformation: () => undefined
    };

    // 1. Projects root: + Add Section, NO decorative Section/Subsection icons, 3-level order (direct projects before subsections), Archive in Row 2 left
    const { rerender } = render(wrap(<ProjectsBrowserView {...baseProps} folderId={null} />));

    expect(screen.getByTestId('add-section-open').textContent).toContain('+ Add Section');
    expect(screen.queryByTestId('add-subsection-open')).toBeNull();
    expect(document.querySelector('.cw-section-icon')).toBeNull();
    expect(screen.queryByTestId('section-breadcrumb')).toBeNull();

    // Verify 3-level nested order: Architecture -> Masterplan (direct) -> Residential -> Courtyard House -> Interiors -> Kitchen Fitout
    const rowOrder = Array.from(document.querySelectorAll('[data-row]')).map((el) => el.getAttribute('data-row'));
    expect(rowOrder).toEqual(['sec-1', 'p-sec', 'sub-2', 'p-sub2', 'sub-3', 'p-sub3']);

    // Verify Archive icon is in Row 2 left beside switcher, NOT in Row 2 right secondary toolbar
    const leftParts = document.querySelector('.cw-page-parts-left')!;
    expect(within(leftParts as HTMLElement).getByTestId('mock-switcher')).toBeTruthy();
    expect(within(leftParts as HTMLElement).getByTestId('projects-filter-archived')).toBeTruthy();
    const rightTools = screen.getByTestId('projects-secondary-toolbar');
    expect(within(rightTools).queryByTestId('projects-filter-archived')).toBeNull();

    // Verify Settings menu has exact labels: Trash, Export Project Data, Project Display Settings, Manage Sections, Manage Storages
    fireEvent.click(screen.getByTestId('projects-settings-btn'));
    expect(screen.getByTestId('projects-filter-trashed').textContent).toContain('Trash');
    expect(screen.getByTestId('projects-settings-export').textContent).toBe('Export Project Data');
    expect(screen.getByTestId('projects-settings-display').textContent).toBe('Project Display Settings');
    expect(screen.getByTestId('projects-settings-sections').textContent).toBe('Manage Sections');
    expect(screen.getByTestId('projects-settings-storage').textContent).toBe('Manage Storages');

    // Verify Edit Project info is removed from Project context menu (§05)
    fireEvent.contextMenu(screen.getByTestId('project-row-p-sec'));
    expect(screen.queryByText(/Edit Project info/i)).toBeNull();

    // 2. Inside Level 1 Section: + Add Subsection, Title first, NO breadcrumbs, NO + Add Section
    rerender(wrap(<ProjectsBrowserView {...baseProps} folderId="sec-1" />));
    expect(screen.queryByTestId('section-breadcrumb')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Architecture');
    expect(screen.queryByTestId('add-section-open')).toBeNull();
    expect(screen.getByTestId('add-subsection-open').textContent).toContain('+ Add Subsection');

    // 3. Inside Level 2 Subsection: + Add Subsection (creates Level 3), NO + Add Section
    rerender(wrap(<ProjectsBrowserView {...baseProps} folderId="sub-2" />));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Residential');
    expect(screen.queryByTestId('add-section-open')).toBeNull();
    expect(screen.getByTestId('add-subsection-open').textContent).toContain('+ Add Subsection');

    // Create a Level 3 Nested Subsection via dialog and verify parentSubsectionId is passed
    fireEvent.click(screen.getByTestId('add-subsection-open'));
    fireEvent.change(screen.getByLabelText(/Nested Subsection name/i), { target: { value: 'Lighting' } });
    fireEvent.click(screen.getByTestId('add-subsection-btn'));
    expect(onCreateSubsection).toHaveBeenCalledWith('sec-1', 'Lighting', 'sub-2');

    // 4. Inside Level 3 Nested Subsection (max permitted depth): NO creation button at all (§08, §09)
    rerender(wrap(<ProjectsBrowserView {...baseProps} folderId="sub-3" />));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Interiors');
    expect(screen.queryByTestId('add-section-open')).toBeNull();
    expect(screen.queryByTestId('add-subsection-open')).toBeNull();
  });

  it('§12 & §13 classifies Storage settings into Local, NAS and Cloud with real connection states', () => {
    render(
      wrap(
        <StorageConnectionsPanel
          overview={{ localDisk: { state: 'connected' }, recentFolders: [], connections: [] }}
          isDesktop
          organisationConnections={[]}
          readOnly={false}
          isOffline={false}
          onConnect={async () => undefined}
          onReconnect={async () => undefined}
          onDisconnect={async () => undefined}
          onReconnectOrganisation={async () => undefined}
          onDisconnectOrganisation={async () => undefined}
        />
      )
    );

    const localGroup = screen.getByTestId('storage-group-local');
    const nasGroup = screen.getByTestId('storage-group-nas');
    const cloudGroup = screen.getByTestId('storage-group-cloud');

    expect(within(localGroup).getByText('Local')).toBeTruthy();
    expect(within(localGroup).getByText('Local Disk')).toBeTruthy();
    expect(within(localGroup).getByText('Connected')).toBeTruthy();

    expect(within(nasGroup).getByText('NAS')).toBeTruthy();
    expect(within(nasGroup).getByText('Network Storage')).toBeTruthy();
    expect(within(nasGroup).getByRole('button', { name: 'Connect Network Storage' })).toBeTruthy();

    expect(within(cloudGroup).getByText('Cloud')).toBeTruthy();
    expect(within(cloudGroup).getByText('Google Drive')).toBeTruthy();
    expect(within(cloudGroup).getByText('Microsoft OneDrive')).toBeTruthy();
    expect(within(cloudGroup).getByText('Dropbox')).toBeTruthy();
  });

  it('§14 Universal Ctrl+Z / Cmd+Z Undo reverses eligible operations once, respects text editing, surfaces permission failure, and clears on sign-out', async () => {
    const undoOp = vi.fn(async () => undefined);
    render(
      wrap(
        <>
          <ToastHost />
          <input data-testid="editor-input" type="text" defaultValue="Draft" />
        </>
      )
    );

    act(() => {
      showToast('Section created.', undoOp, undefined, { undoneMessage: 'Section removed.' });
    });
    expect(getUndoCount()).toBe(1);
    expect(screen.getByTestId('toast').textContent).toContain('Section created.');

    // Ctrl+Z inside a text input MUST NOT trigger application Undo (§14)
    const input = screen.getByTestId('editor-input');
    input.focus();
    fireEvent.keyDown(input, { key: 'z', ctrlKey: true });
    expect(undoOp).not.toHaveBeenCalled();
    expect(getUndoCount()).toBe(1);

    // Dismiss toast manually — session UndoManager still retains the operation for Ctrl+Z
    fireEvent.click(screen.getByLabelText('Dismiss'));
    expect(screen.queryByTestId('toast')).toBeNull();
    expect(getUndoCount()).toBe(1);

    // Ctrl+Z outside text input executes Undo exactly once
    document.body.focus();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(undoOp).toHaveBeenCalledTimes(1));
    expect(getUndoCount()).toBe(0);

    // Permission-revoked Undo failure surfaces real error honestly
    const deniedUndo = vi.fn(async () => {
      throw new Error('Permission denied: you no longer have access to modify Sections.');
    });
    act(() => {
      showToast('Section renamed.', deniedUndo);
    });
    fireEvent.keyDown(window, { key: 'z', metaKey: true }); // Cmd+Z on macOS
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('Permission denied'));

    // Irreversible operations register zero Undo entries
    act(() => {
      showToast('Project permanently deleted');
    });
    expect(getUndoCount()).toBe(0);
    expect(screen.queryByTestId('toast-undo-btn')).toBeNull();

    // Sign-out clears Undo history so another user cannot reverse prior session actions
    act(() => {
      showToast('Task updated.', vi.fn());
    });
    expect(getUndoCount()).toBe(1);
    act(() => {
      clearUndoHistory();
    });
    expect(getUndoCount()).toBe(0);
  });

  it('Universal PageHead renders two-row layout cleanly and omits Row 2 when unused', () => {
    const { container, rerender } = render(
      wrap(<PageHead title="Storage" primaryAction={<button type="button">+ New</button>} />)
    );
    expect(container.querySelector('.cw-page-parts')).toBeNull();

    rerender(
      wrap(
        <PageHead
          title="Projects"
          primaryAction={<button type="button">+ New Project</button>}
          archiveControl={<button type="button" aria-label="Archived Projects">A</button>}
          secondaryTools={<button type="button">View</button>}
        >
          <span>Projects | Others | All</span>
        </PageHead>
      )
    );
    expect(container.querySelector('.cw-page-parts')).not.toBeNull();
    expect(container.querySelector('.cw-page-parts-left')?.textContent).toContain('Projects | Others | All');
    expect(container.querySelector('.cw-page-secondary-tools')?.textContent).toContain('View');
  });
});
