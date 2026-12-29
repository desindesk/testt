import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  computeProjectWorkSpaceDashboardSummary,
  detectApplicationFromFileName,
  evaluateWorkSpaceMetadataFieldMerge,
  filterWorkSpaceFiles,
  sortWorkSpaceFiles
} from '@cwos/domain';
import {
  OrgSettingsGeneralPanel,
  ProjectDashboardView, type ProjectDashboardPayload,
  StorageConnectionsPanel,
  WorkSpaceEntryItem,
  WorkSpaceView,
  WorkSpaceViewPreferences
} from '@cwos/ui';

const BASE_PREFS: WorkSpaceViewPreferences = {
  showFolderCounts: true,
  viewMode: 'details',
  sortBy: 'name',
  sortDirection: 'asc',
  hiddenColumns: [],
  columnOrder: ['description', 'stage', 'progress', 'referenceNumber', 'application'],
  columnWidths: {},
  expandedFolderKeys: []
};

const makeNoopProps = () => ({
  projectId: '11111111-1111-4111-8111-111111111111',
  projectName: 'North Wing Studio',
  effectiveAccess: 'edit' as const,
  orgLifecycle: 'active' as const,
  projectLifecycle: 'active' as const,
  isOffline: false,
  hasDesktopCompanion: true,
  approvedStages: [{ id: 'st-1', label: 'Schematic Design', sortOrder: 0 }],
  preferences: BASE_PREFS,
  temporaryDashboardFilter: null,
  includeHidden: false,
  clipboardItem: null,
  onUpdatePreferences: () => undefined,
  onClearDashboardFilter: () => undefined,
  onToggleIncludeHidden: () => undefined,
  onAddFiles: () => undefined,
  onAddFolder: () => undefined,
  onCreateFolder: async () => undefined,
  onOpenFile: async () => undefined,
  onShowInFolder: async () => undefined,
  onRenameEntry: async () => undefined,
  onCopyOrMoveEntry: async () => undefined,
  onDeleteFromStorage: async () => undefined,
  onSetClipboard: () => undefined,
  onPasteIntoFolder: async () => undefined,
  onSetVisibility: async () => undefined,
  onRemoveInclusion: async () => undefined,
  onTogglePin: async () => undefined,
  onDisconnectConnection: async () => undefined,
  onReconnectConnection: async () => undefined,
  onLocateEntry: async () => undefined,
  onUpdateMetadata: async () => undefined
});

describe('Phase 07 Unit — Work Space Domain Helpers, Stage & Progress Rules, & UI Layout', () => {
  it('detects design-studio applications without claiming binary content understanding', () => {
    expect(detectApplicationFromFileName('Level01.dwg')).toMatchObject({
      detectedApplication: 'AutoCAD',
      contentUnderstood: false
    });
    expect(detectApplicationFromFileName('Tower.rvt')).toMatchObject({
      detectedApplication: 'Autodesk Revit',
      contentUnderstood: false
    });
    expect(detectApplicationFromFileName('Massing.skp').detectedApplication).toBe('SketchUp');
    expect(detectApplicationFromFileName('Facade.3dm').detectedApplication).toBe('Rhino 3D');
    expect(detectApplicationFromFileName('Poster.psd').detectedApplication).toBe('Adobe Photoshop');
    expect(detectApplicationFromFileName('Site.geojson').detectedApplication).toBe('GIS');
    expect(detectApplicationFromFileName('Render.exr').detectedApplication).toBe('Render / Image');
    expect(detectApplicationFromFileName('Spec.pdf')).toMatchObject({
      detectedApplication: 'PDF Document',
      textExtractionSupported: true
    });
  });

  it('distinguishes unset Progress and Stage as Not set in Dashboard aggregates and filters', () => {
    const summary = computeProjectWorkSpaceDashboardSummary([
      { stage: 'Concept', progress: 'Not Started' },
      { stage: null, progress: null },
      { stage: 'Concept', progress: 'In Progress' },
      { stage: 'Hidden', progress: 'Complete', hiddenFromSection: true }
    ]);

    expect(summary.totalVisibleFiles).toBe(3);
    expect(summary.byStage).toEqual([
      { label: 'Concept', count: 2 },
      { label: 'Not set', count: 1 }
    ]);
    expect(summary.byProgress).toEqual([
      { label: 'Not set', count: 1 },
      { label: 'Not Started', count: 1 },
      { label: 'In Progress', count: 1 }
    ]);

    const filteredUnset = filterWorkSpaceFiles(
      [
        { name: 'A.pdf', stage: 'Concept', progress: null },
        { name: 'B.pdf', stage: null, progress: 'Not Started' }
      ],
      { progress: '__UNSET__' }
    );
    expect(filteredUnset.map((f) => f.name)).toEqual(['A.pdf']);

    const sortedByProg = sortWorkSpaceFiles(
      [
        { name: 'Z.pdf', progress: null },
        { name: 'B.pdf', progress: 'Complete' },
        { name: 'A.pdf', progress: 'Not Started' }
      ],
      'progress'
    );
    expect(sortedByProg.map((f) => f.name)).toEqual(['A.pdf', 'B.pdf', 'Z.pdf']);
  });

  it('merges disjoint Work Space metadata field edits and flags same-field conflicts', () => {
    const current = {
      description: 'Initial desc',
      stage: null,
      progress: 'Not Started' as const,
      referenceNumber: 'A-101',
      fieldRevisions: { description: 2, stage: 1, progress: 1, referenceNumber: 1 }
    };

    // Offline client edited progress (at rev 1) while server previously bumped description to rev 2
    const merged = evaluateWorkSpaceMetadataFieldMerge({
      current,
      patch: { progress: 'In Progress' },
      baseFieldRevisions: { progress: 1 },
      fallbackBaseRevision: 1
    });
    expect(merged.outcome).toBe('merged');
    if (merged.outcome === 'merged') {
      expect(merged.mergedState.description).toBe('Initial desc');
      expect(merged.mergedState.progress).toBe('In Progress');
      expect(merged.mergedState.fieldRevisions.progress).toBe(2);
    }

    // Stale edit to description (expected rev 1, actual rev 2) -> conflict!
    const conflict = evaluateWorkSpaceMetadataFieldMerge({
      current,
      patch: { description: 'Stale overwrite' },
      baseFieldRevisions: { description: 1 },
      fallbackBaseRevision: 1
    });
    expect(conflict).toEqual({ outcome: 'conflict', conflictingFields: ['description'] });
  });

  it('renders Empty Work Space without forcing storage setup and omits creation tools in View mode', () => {
    const htmlEdit = renderToStaticMarkup(
      React.createElement(WorkSpaceView, {
        ...makeNoopProps(),
        entries: [],
        connections: []
      })
    );
    expect(htmlEdit).toContain('No files in this Project yet');
    expect(htmlEdit).toContain('Add Files');
    expect(htmlEdit).toContain('Add Folder');
    expect(htmlEdit).toContain('New Folder');
    expect(htmlEdit).toContain('Do this later');
    expect(htmlEdit).not.toContain('New File');

    const htmlView = renderToStaticMarkup(
      React.createElement(WorkSpaceView, {
        ...makeNoopProps(),
        effectiveAccess: 'view',
        entries: [],
        connections: []
      })
    );
    expect(htmlView).toContain('No files yet');
    expect(htmlView).not.toContain('Add Files');
    expect(htmlView).not.toContain('Add Folder');
    expect(htmlView).not.toContain('+ New Folder');
  });

  it('renders nested folder headings, direct-only folder counts, one heading for all folders, standalone files, and ProjectShell Dashboard summary', () => {
    const connRoot = '22222222-2222-4222-8222-111111111111';
    const connSolo = '33333333-3333-4333-8333-111111111111';
    const entries: WorkSpaceEntryItem[] = [
      {
        inclusionId: 'inc-solo',
        sourceIdentityId: 'id-solo',
        overlappingInclusionIds: ['inc-solo'],
        connectionId: connSolo,
        connectionDisplayName: 'Brief.pdf',
        providerKind: 'local_fs',
        relativePath: '',
        parentRelativePath: '',
        isDirectory: false,
        isFolderRoot: false,
        displayName: 'Brief.pdf',
        availability: 'available',
        hiddenFromSection: false,
        fileSizeBytes: null,
        detectedApplication: 'PDF Document',
        description: 'Client Brief',
        stage: null,
        progress: null,
        referenceNumber: 'DOC-01',
        rowRevision: 1,
        fieldRevisions: { description: 1, stage: 1, progress: 1, referenceNumber: 1 },
        lastModifiedAt: null,
        storageLocationLabel: 'Brief.pdf',
        pinned: false
      },
      {
        inclusionId: 'inc-sub',
        sourceIdentityId: 'id-sub',
        overlappingInclusionIds: ['inc-sub'],
        connectionId: connRoot,
        connectionDisplayName: 'DrawingsRoot',
        providerKind: 'local_fs',
        relativePath: '01 Plans',
        parentRelativePath: '',
        isDirectory: true,
        isFolderRoot: false,
        displayName: '01 Plans',
        availability: 'available',
        hiddenFromSection: false,
        fileSizeBytes: null,
        detectedApplication: 'Folder',
        description: null,
        stage: null,
        progress: null,
        referenceNumber: null,
        rowRevision: 1,
        fieldRevisions: { description: 1, stage: 1, progress: 1, referenceNumber: 1 },
        lastModifiedAt: null,
        storageLocationLabel: 'DrawingsRoot/01 Plans',
        pinned: false
      },
      {
        inclusionId: 'inc-leaf',
        sourceIdentityId: 'id-leaf',
        overlappingInclusionIds: ['inc-leaf'],
        connectionId: connRoot,
        connectionDisplayName: 'DrawingsRoot',
        providerKind: 'local_fs',
        relativePath: '01 Plans/EmptyArchive',
        parentRelativePath: '01 Plans',
        isDirectory: true,
        isFolderRoot: false,
        displayName: 'EmptyArchive',
        availability: 'available',
        hiddenFromSection: false,
        fileSizeBytes: null,
        detectedApplication: 'Folder',
        description: null,
        stage: null,
        progress: null,
        referenceNumber: null,
        rowRevision: 1,
        fieldRevisions: { description: 1, stage: 1, progress: 1, referenceNumber: 1 },
        lastModifiedAt: null,
        storageLocationLabel: 'DrawingsRoot/01 Plans/EmptyArchive',
        pinned: false
      },
      {
        inclusionId: 'inc-dwg',
        sourceIdentityId: 'id-dwg',
        overlappingInclusionIds: ['inc-dwg'],
        connectionId: connRoot,
        connectionDisplayName: 'DrawingsRoot',
        providerKind: 'local_fs',
        relativePath: '01 Plans/Level1.dwg',
        parentRelativePath: '01 Plans',
        isDirectory: false,
        isFolderRoot: false,
        displayName: 'Level1.dwg',
        availability: 'available',
        hiddenFromSection: false,
        fileSizeBytes: null,
        detectedApplication: 'AutoCAD',
        description: 'Ground floor plan',
        stage: 'Schematic Design',
        progress: 'In Progress',
        referenceNumber: 'A-100',
        rowRevision: 1,
        fieldRevisions: { description: 1, stage: 1, progress: 1, referenceNumber: 1 },
        lastModifiedAt: null,
        storageLocationLabel: 'DrawingsRoot/01 Plans/Level1.dwg',
        pinned: true
      }
    ];

    const html = renderToStaticMarkup(
      React.createElement(WorkSpaceView, {
        ...makeNoopProps(),
        connections: [
          {
            connectionId: connRoot,
            providerKind: 'local_fs',
            displayName: 'DrawingsRoot',
            state: 'connected',
            entryCount: 3,
            isFolderRoot: true,
            disconnectedAt: null
          },
          {
            connectionId: connSolo,
            providerKind: 'local_fs',
            displayName: 'Brief.pdf',
            state: 'connected',
            entryCount: 1,
            isFolderRoot: false,
            disconnectedAt: null
          }
        ],
        entries
      })
    );

    // One heading for the whole list, however many folders it has (UX-106)
    expect(html.split('ws-column-header').length - 1).toBe(1);
    expect(html).toContain('Brief.pdf');
    expect(html).toContain('01 Plans');
    // Direct-only count on DrawingsRoot: 0 direct files · 1 subfolder (NOT recursive Level1.dwg!)
    expect(html).toContain('>1 folder<');
    // Direct-only count on 01 Plans: 1 file · 1 subfolder
    expect(html).toContain('1 file, 1 folder');
    expect(html).toContain('Empty folder');
    expect(html).toContain('Name');
    expect(html).toContain('Description');
    expect(html).toContain('Stage');
    expect(html).toContain('Progress');
    expect(html).toContain('Application');
    expect(html).toContain('AutoCAD');
    expect(html).toContain('Reference No.');
    expect(html).toContain('A-100');
    // Type, Size, Availability and Date Modified remain out of Project Files columns (§13).
    for (const gone of ['Availability', 'Size', 'Modified']) expect(html, gone).not.toContain(gone);
    expect(html).not.toContain('Grid view');

    // The numbers are on the Dashboard itself. The Project frame around it only holds the name and the tabs.
    const dashHtml = renderToStaticMarkup(
      React.createElement(ProjectDashboardView, {
        projectName: 'North Wing Studio',
        chartsKey: 'test',
        data: {
          projectId: 'p', computedAt: '2026-12-24T08:00:00Z', upNext: [], needsAttention: [],
          workSpace: { totalFiles: 2, hasSources: true, coverageIncomplete: false, unavailableConnections: 0, chartType: 'pie', progressBuckets: [{ label: 'Not set', count: 1 }, { label: 'Not Started', count: 0 }, { label: 'In Progress', count: 1 }], stageBuckets: [{ label: 'Schematic Design', count: 1 }, { label: 'Not set', count: 1 }] },
          tasks: { activeCount: 0, overdueCount: 0, dueThisWeekCount: 0, unassignedCount: 0, highPriorityCount: 0 }, responsibility: { projectTeamMemberCount: 1, visibleEntities: [], omittedAssigneeCount: 0 }
        } as ProjectDashboardPayload
      })
    );
    expect(dashHtml).toContain('Files (2)');
    expect(dashHtml).toContain('Not set: 1');
    expect(dashHtml).toContain('Not Started: 0');
    expect(dashHtml).toContain('In Progress: 1');
    expect(dashHtml).toContain('Stage Schematic Design: 1');
  });

  it('renders Organisation Settings General Stages & Connections panels and preserves >6 Stage buckets cleanly', () => {
    const emptyGeneralHtml = renderToStaticMarkup(
      React.createElement(OrgSettingsGeneralPanel, {
        orgName: 'Studio North',
        orgLifecycle: 'active',
        isOffline: false,
        stages: [],
        onSaveStages: async () => undefined
      })
    );
    expect(emptyGeneralHtml).toContain('Studio North');
    expect(emptyGeneralHtml).toContain('There are no Stages yet');

    const restrictedGeneralHtml = renderToStaticMarkup(
      React.createElement(OrgSettingsGeneralPanel, {
        orgName: 'Studio North',
        orgLifecycle: 'restricted',
        isOffline: false,
        stages: [{ id: 's-1', label: 'Concept Design', sortOrder: 0, isActive: true }],
        onSaveStages: async () => undefined
      })
    );
    expect(restrictedGeneralHtml).toContain('Organisation is read-only');
    expect(restrictedGeneralHtml).toContain('Concept Design');

    const connectionsHtml = renderToStaticMarkup(
      React.createElement(StorageConnectionsPanel, {
        overview: { localDisk: { state: 'connected' }, recentFolders: [], connections: [] },
        isDesktop: true,
        readOnly: false,
        isOffline: false,
        organisationConnections: [
          {
            connectionId: 'c-1',
            providerKind: 'google_drive',
            displayName: 'Google Drive Archive',
            providerAccountRef: 'drive@studio.test',
            state: 'reauth_required',
            scopeOwnership: 'organisation',
            affectedProjectCount: 2,
            disconnectedAt: null
          }
        ],
        onConnect: async () => undefined,
        onReconnect: async () => undefined,
        onDisconnect: async () => undefined,
        onReconnectOrganisation: async () => undefined,
        onDisconnectOrganisation: async () => undefined
      })
    );
    expect(connectionsHtml).toContain('Google Drive');
    expect(connectionsHtml).toContain('Needs sign-in');
    expect(connectionsHtml).toContain('Used by 2 Projects');

    // Never collapse >6 custom Stage values into an artificial 'Other' bucket (§15 / Dashboard contract)
    const manyStageSummary = computeProjectWorkSpaceDashboardSummary(
      ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'].map((stage) => ({
        stage,
        progress: null
      }))
    );
    expect(manyStageSummary.byStage).toHaveLength(7);
    expect(manyStageSummary.byStage.some((b) => b.label === 'Other')).toBe(false);
  });
});
