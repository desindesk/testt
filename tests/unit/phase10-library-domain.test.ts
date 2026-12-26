import { describe, expect, it } from 'vitest';
import {
  LibraryConnectionSummary,
  LibraryEntry,
  buildLibraryTree,
  computeLibraryNeedsAttention,
  maskProtectedLibraryEntry,
  resolveLibraryAllowedActions,
  searchLibraryEntries
} from '@cwos/domain';

function makeLibEntry(overrides: Partial<LibraryEntry>): LibraryEntry {
  return {
    inclusionId: 'inc-1',
    physicalIdentityId: 'phys-1',
    overlappingInclusionIds: ['inc-1'],
    connectionId: 'conn-1',
    connectionDisplayName: 'Studio NAS',
    providerKind: 'nas_smb',
    sectionScope: 'organisation_library',
    displayName: 'OakVeneer.jpg',
    isDirectory: false,
    isFolderRoot: false,
    relativePath: 'Materials/OakVeneer.jpg',
    parentRelativePath: 'Materials',
    availability: 'available',
    hiddenFromSection: false,
    isDisconnected: false,
    storageLocationLabel: 'Studio NAS/Materials/OakVeneer.jpg',
    fileSizeBytes: 512000,
    lastModifiedAt: '2026-10-20T10:00:00.000Z',
    fileType: 'JPG File',
    description: 'Warm oak for reception wall panelling',
    descriptionRowRevision: 1,
    descriptionUpdatedAt: '2026-10-20T12:00:00.000Z',
    ...overrides
  };
}

describe('Phase 10 Unit — Organisation Library & Project Library Domain Rules', () => {
  it('builds real nested folder hierarchy with folder-first sort, file-only descriptions, and full-library search', () => {
    const entries: LibraryEntry[] = [
      makeLibEntry({
        inclusionId: 'dir-mat',
        physicalIdentityId: 'p-mat',
        displayName: 'Materials',
        isDirectory: true,
        isFolderRoot: true,
        relativePath: 'Materials',
        parentRelativePath: '',
        description: 'Should be stripped on folders'
      }),
      makeLibEntry({
        inclusionId: 'file-oak',
        physicalIdentityId: 'p-oak',
        displayName: 'OakVeneer.jpg',
        relativePath: 'Materials/OakVeneer.jpg',
        parentRelativePath: 'Materials',
        fileType: 'JPG File',
        lastModifiedAt: '2026-10-10T10:00:00.000Z',
        description: 'Warm oak for reception wall panelling'
      }),
      makeLibEntry({
        inclusionId: 'file-cat',
        physicalIdentityId: 'p-cat',
        displayName: 'LightingCatalogue.pdf',
        relativePath: 'LightingCatalogue.pdf',
        parentRelativePath: '',
        fileType: 'PDF File',
        lastModifiedAt: '2026-10-25T10:00:00.000Z',
        description: 'Architectural pendant specifications'
      }),
      makeLibEntry({
        inclusionId: 'file-revoked',
        physicalIdentityId: 'p-rev',
        displayName: 'RestrictedMaster.pdf',
        relativePath: 'RestrictedMaster.pdf',
        parentRelativePath: '',
        availability: 'permission_revoked',
        description: 'Secret description'
      })
    ];

    const tree = buildLibraryTree(entries, 'name_asc');
    // Folder first, then root files A-Z
    expect(tree[0]!.entry.displayName).toBe('Materials');
    expect(tree[0]!.entry.description).toBeNull(); // Folders NEVER carry descriptions
    expect(tree[0]!.children[0]!.entry.displayName).toBe('OakVeneer.jpg');
    expect(tree[1]!.entry.displayName).toBe('LightingCatalogue.pdf');
    // Revoked entry is masked
    expect(tree[2]!.entry.displayName).toBe('Unavailable file (no storage access)');
    expect(tree[2]!.entry.description).toBeNull();

    // Search matches filename AND file description across collapsed folders, excluding revoked items
    expect(searchLibraryEntries(entries, 'reception').map((e) => e.displayName)).toEqual(['OakVeneer.jpg']);
    // A folder brings what lies in it, after the folder itself.
    expect(searchLibraryEntries(entries, 'material').map((e) => e.displayName)).toEqual(['Materials', 'OakVeneer.jpg']);
    expect(searchLibraryEntries(entries, 'pendant').map((e) => e.displayName)).toEqual(['LightingCatalogue.pdf']);
    expect(searchLibraryEntries(entries, 'Secret')).toHaveLength(0);
  });

  it('counts actionable Needs Attention issues per broken connection (not per descendant)', () => {
    const brokenEntries: LibraryEntry[] = [
      makeLibEntry({ inclusionId: 'e1', connectionId: 'c-od', availability: 'temporarily_unavailable' }),
      makeLibEntry({ inclusionId: 'e2', connectionId: 'c-od', availability: 'temporarily_unavailable' }),
      makeLibEntry({ inclusionId: 'e3', connectionId: 'c-od', availability: 'temporarily_unavailable' })
    ];
    const connections: LibraryConnectionSummary[] = [
      {
        connectionId: 'c-od',
        providerKind: 'onedrive',
        displayName: 'OneDrive Library',
        state: 'temporarily_unavailable',
        entryCount: 3,
        isFolderRoot: true,
        disconnectedAt: null
      }
    ];
    const attention = computeLibraryNeedsAttention(brokenEntries, connections);
    expect(attention.count).toBe(1); // 1 broken connection = 1 actionable issue, not 3!
    expect(attention.issues[0]!.affectedEntries).toHaveLength(3);

    // Zero issues when healthy
    const healthy = computeLibraryNeedsAttention([], [
      { ...connections[0]!, state: 'connected' }
    ]);
    expect(healthy.count).toBe(0);
  });

  it('enforces Organisation Library Member read-only + Copy-to-Project vs Admin/Owner management and Project Library permissions', () => {
    const file = makeLibEntry({ isDirectory: false, isFolderRoot: false, parentRelativePath: '' });
    const folder = makeLibEntry({ isDirectory: true, isFolderRoot: true, parentRelativePath: '' });

    // Ordinary Member on Organisation Library: open, details, copy_to_project_library, copy_to_work_space ONLY
    const memberOrgActions = resolveLibraryAllowedActions({
      scope: 'organisation_library',
      entry: file,
      orgRole: 'member',
      orgLifecycle: 'active',
      hasAnyEditableProject: true
    });
    expect(memberOrgActions).toEqual(['open', 'details', 'copy_to_project_library', 'copy_to_work_space']);
    expect(memberOrgActions).not.toContain('rename');
    expect(memberOrgActions).not.toContain('move');
    expect(memberOrgActions).not.toContain('cut');
    expect(memberOrgActions).not.toContain('delete_from_storage');
    expect(memberOrgActions).not.toContain('edit_description');

    // Admin on Organisation Library: can edit file description, rename, move, delete; NEVER edit folder description
    const adminFileActions = resolveLibraryAllowedActions({
      scope: 'organisation_library',
      entry: file,
      orgRole: 'admin',
      orgLifecycle: 'active'
    });
    expect(adminFileActions).toContain('edit_description');
    expect(adminFileActions).toContain('delete_from_storage');

    const adminFolderActions = resolveLibraryAllowedActions({
      scope: 'organisation_library',
      entry: folder,
      orgRole: 'admin',
      orgLifecycle: 'active'
    });
    expect(adminFolderActions).not.toContain('edit_description');

    // Project Library Edit: can edit description & rename, CANNOT Delete from Storage
    const projEditActions = resolveLibraryAllowedActions({
      scope: 'project_library',
      entry: file,
      orgRole: 'member',
      orgLifecycle: 'active',
      projectAccess: 'edit',
      projectLifecycle: 'active'
    });
    expect(projEditActions).toContain('edit_description');
    expect(projEditActions).toContain('copy_to_work_space');
    expect(projEditActions).not.toContain('delete_from_storage');

    // Revoked privacy masking strips description too
    const masked = maskProtectedLibraryEntry(makeLibEntry({ availability: 'permission_revoked' }));
    expect(masked.description).toBeNull();
    expect(masked.storageLocationLabel).toBeNull();
  });
});
