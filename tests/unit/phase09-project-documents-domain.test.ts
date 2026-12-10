import { describe, expect, it } from 'vitest';
import {
  ProjectDocumentEntry,
  buildProjectDocumentsTree,
  isValidDocumentPhysicalDestination,
  maskProtectedDocumentEntry,
  resolveProjectDocumentAllowedActions,
  selectOverviewDocumentsPreview
} from '@cwos/domain';

function makeEntry(overrides: Partial<ProjectDocumentEntry>): ProjectDocumentEntry {
  return {
    inclusionId: 'inc-1',
    physicalIdentityId: 'phys-1',
    overlappingInclusionIds: ['inc-1'],
    connectionId: 'conn-1',
    connectionDisplayName: 'Studio NAS',
    providerKind: 'nas_smb',
    displayName: 'Contract.pdf',
    isDirectory: false,
    isFolderRoot: false,
    relativePath: 'Contract.pdf',
    parentRelativePath: '',
    availability: 'available',
    hiddenFromSection: false,
    isDisconnected: false,
    storageLocationLabel: 'Studio NAS/Contract.pdf',
    fileSizeBytes: 2048,
    lastModifiedAt: '2026-10-20T10:00:00.000Z',
    fileType: 'PDF File',
    ...overrides
  };
}

describe('Phase 09 Unit — Project Documents Hierarchy, Sort, Actions & Privacy', () => {
  it('builds real nested folder hierarchy with empty folders preserved and root files at top level', () => {
    const entries: ProjectDocumentEntry[] = [
      makeEntry({
        inclusionId: 'dir-contracts',
        physicalIdentityId: 'p-c',
        displayName: 'Contracts',
        isDirectory: true,
        isFolderRoot: true,
        relativePath: 'Contracts',
        parentRelativePath: '',
        lastModifiedAt: '2026-10-10T10:00:00.000Z'
      }),
      makeEntry({
        inclusionId: 'dir-nested',
        physicalIdentityId: 'p-n',
        displayName: 'Signed',
        isDirectory: true,
        isFolderRoot: false,
        relativePath: 'Contracts/Signed',
        parentRelativePath: 'Contracts',
        lastModifiedAt: '2026-10-12T10:00:00.000Z'
      }),
      makeEntry({
        inclusionId: 'file-nested',
        physicalIdentityId: 'p-fn',
        displayName: 'ClientAgreement.pdf',
        relativePath: 'Contracts/Signed/ClientAgreement.pdf',
        parentRelativePath: 'Contracts/Signed',
        lastModifiedAt: '2026-10-15T10:00:00.000Z'
      }),
      makeEntry({
        inclusionId: 'dir-empty',
        physicalIdentityId: 'p-e',
        displayName: 'Approvals',
        isDirectory: true,
        isFolderRoot: true,
        relativePath: 'Approvals',
        parentRelativePath: '',
        lastModifiedAt: '2026-10-25T10:00:00.000Z'
      }),
      makeEntry({
        inclusionId: 'file-root',
        physicalIdentityId: 'p-r',
        displayName: 'ProjectBrief.pdf',
        relativePath: 'ProjectBrief.pdf',
        parentRelativePath: '',
        lastModifiedAt: '2026-10-26T10:00:00.000Z'
      }),
      makeEntry({
        inclusionId: 'file-disconnected',
        physicalIdentityId: 'p-d',
        displayName: 'OldArchive.pdf',
        isDisconnected: true
      })
    ];

    // Default sort: Name A-Z, folders first
    const treeAsc = buildProjectDocumentsTree(entries, 'name_asc');
    expect(treeAsc.map((n) => n.entry.displayName)).toEqual(['Approvals', 'Contracts', 'ProjectBrief.pdf']);
    expect(treeAsc[0]!.children).toHaveLength(0); // Empty connected folder preserved
    expect(treeAsc[1]!.children[0]!.entry.displayName).toBe('Signed');
    expect(treeAsc[1]!.children[0]!.children[0]!.entry.displayName).toBe('ClientAgreement.pdf');
    expect(treeAsc[1]!.children[0]!.children[0]!.depth).toBe(2);

    // Name Z-A: still folders first!
    const treeZa = buildProjectDocumentsTree(entries, 'name_za');
    expect(treeZa.map((n) => n.entry.displayName)).toEqual(['Contracts', 'Approvals', 'ProjectBrief.pdf']);

    // Last modified newest first: still folders first!
    const treeMod = buildProjectDocumentsTree(entries, 'last_modified_desc');
    expect(treeMod.map((n) => n.entry.displayName)).toEqual(['Approvals', 'Contracts', 'ProjectBrief.pdf']);

    // Overview preview stays strictly folders A-Z then files A-Z regardless of full browser sort
    const preview = selectOverviewDocumentsPreview(
      entries.map((e) => ({
        inclusionId: e.inclusionId,
        physicalIdentityId: e.physicalIdentityId,
        connectionId: e.connectionId,
        connectionDisplayName: e.connectionDisplayName,
        providerKind: e.providerKind,
        sectionScope: 'project_documents',
        displayName: e.displayName,
        isDirectory: e.isDirectory,
        isFolderRoot: e.isFolderRoot,
        relativePath: e.relativePath,
        parentRelativePath: e.parentRelativePath,
        availability: e.availability,
        hiddenFromSection: e.hiddenFromSection,
        isDisconnected: e.isDisconnected,
        storageLocationLabel: e.storageLocationLabel
      }))
    );
    expect(preview.map((p) => p.displayName)).toEqual(['Approvals', 'Contracts', 'ProjectBrief.pdf']);
  });

  it('enforces centralised permission-aware actions for View, Edit, Full Access, Offline and auto-discovered vs standalone', () => {
    const standaloneFile = makeEntry({ isFolderRoot: false, parentRelativePath: '' });
    const discoveredChild = makeEntry({ isFolderRoot: false, parentRelativePath: 'Contracts' });

    // Project View: Open + Details only
    expect(
      resolveProjectDocumentAllowedActions({
        entry: standaloneFile,
        effectiveAccess: 'view',
        orgLifecycle: 'active',
        projectLifecycle: 'active'
      })
    ).toEqual(['open', 'details']);

    // Project Edit on standalone file: Remove (not Hide), NO Delete from Storage
    const editStandalone = resolveProjectDocumentAllowedActions({
      entry: standaloneFile,
      effectiveAccess: 'edit',
      orgLifecycle: 'active',
      projectLifecycle: 'active'
    });
    expect(editStandalone).toContain('rename');
    expect(editStandalone).toContain('remove_from_documents');
    expect(editStandalone).not.toContain('hide_from_documents');
    expect(editStandalone).not.toContain('delete_from_storage');

    // Project Edit on auto-discovered child: Hide (not Remove)
    const editChild = resolveProjectDocumentAllowedActions({
      entry: discoveredChild,
      effectiveAccess: 'edit',
      orgLifecycle: 'active',
      projectLifecycle: 'active'
    });
    expect(editChild).toContain('hide_from_documents');
    expect(editChild).not.toContain('remove_from_documents');

    // Project Full Access with provider delete permission: includes Delete from Storage
    const fullActions = resolveProjectDocumentAllowedActions({
      entry: standaloneFile,
      effectiveAccess: 'full',
      orgLifecycle: 'active',
      projectLifecycle: 'active',
      providerCanDelete: true
    });
    expect(fullActions).toContain('delete_from_storage');

    // Offline: blocks physical mutations (never blindly queues physical Copy/Move/Rename/Delete)
    const offlineActions = resolveProjectDocumentAllowedActions({
      entry: standaloneFile,
      effectiveAccess: 'full',
      orgLifecycle: 'active',
      projectLifecycle: 'active',
      isOffline: true
    });
    expect(offlineActions).toContain('open');
    expect(offlineActions).not.toContain('rename');
    expect(offlineActions).not.toContain('move');
    expect(offlineActions).not.toContain('copy');
    expect(offlineActions).not.toContain('delete_from_storage');
  });

  it('masks protected filename, path, size and timestamps when provider permission is revoked', () => {
    const revoked = maskProtectedDocumentEntry(
      makeEntry({
        displayName: 'ConfidentialBid.pdf',
        relativePath: 'Private/ConfidentialBid.pdf',
        storageLocationLabel: 'NAS/Private/ConfidentialBid.pdf',
        availability: 'permission_revoked'
      })
    );
    expect(revoked.displayName).toBe('Unavailable file (no storage access)');
    expect(revoked.relativePath).toBe('');
    expect(revoked.storageLocationLabel).toBeNull();
    expect(revoked.fileSizeBytes).toBeNull();
    expect(revoked.lastModifiedAt).toBeNull();
  });

  it('rejects virtual root or disconnected storage destinations for New Folder / Move / Copy', () => {
    expect(isValidDocumentPhysicalDestination({ destinationConnectionId: '' })).toBe(false);
    expect(isValidDocumentPhysicalDestination({ destinationConnectionId: null })).toBe(false);
    expect(
      isValidDocumentPhysicalDestination({ destinationConnectionId: 'conn-1', isDisconnected: true })
    ).toBe(false);
    expect(
      isValidDocumentPhysicalDestination({ destinationConnectionId: 'conn-1', isDisconnected: false })
    ).toBe(true);
  });
});
