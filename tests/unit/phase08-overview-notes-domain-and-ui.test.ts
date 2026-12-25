import { describe, expect, it } from 'vitest';
import {
  ABOUT_COLLAPSE_CHAR_THRESHOLD,
  OverviewDocumentEntryInput,
  ProjectNoteSummary,
  evaluateAttachmentCollaboratorWarning,
  evaluateNoteDraftState,
  filterProjectNotes,
  sanitizeRichTextHtml,
  selectOverviewDocumentsPreview,
  selectOverviewNotesPreview,
  shouldCollapseAboutContent,
  sortProjectNotes,
  stripRichTextToPlainText,
  validateSafeRichTextUrl
} from '@cwos/domain';

describe('Phase 08 Unit — Overview, About, Project Notes & Documents Preview Domain Rules', () => {
  describe('Rich-text sanitisation and validation (Product §§8.1, 9; UX §§21.3, 31.2)', () => {
    it('preserves headings, emphasis, lists and safe links while stripping XSS and unsupported embeds', () => {
      const dirty = `
        <h2>Project Scope</h2>
        <p>Key <strong>deliverables</strong> and <em>constraints</em>.</p>
        <ul><li>Site survey</li><li>Permit package</li></ul>
        <ol><li>Concept</li><li>Tender</li></ol>
        <a href="https://studio.example.com/brief" onclick="alert(1)">Brief</a>
        <a href="javascript:alert('xss')">Bad Link</a>
        <script>alert('evil')</script>
        <iframe src="https://evil.example.com"></iframe>
        <table><tr><td>Unsupported table</td></tr></table>
      `;
      const clean = sanitizeRichTextHtml(dirty);
      expect(clean).toContain('<h2>Project Scope</h2>');
      expect(clean).toContain('<strong>deliverables</strong>');
      expect(clean).toContain('<em>constraints</em>');
      expect(clean).toContain('<ul><li>Site survey</li><li>Permit package</li></ul>');
      expect(clean).toContain('<ol><li>Concept</li><li>Tender</li></ol>');
      expect(clean).toContain('href="https://studio.example.com/brief"');
      expect(clean).toContain('rel="noopener noreferrer"');
      expect(clean).not.toContain('onclick');
      expect(clean).not.toContain('javascript:');
      expect(clean).not.toContain('<script');
      expect(clean).not.toContain('<iframe');
      expect(clean).not.toContain('<table');
    });

    it('validates only http, https, and mailto URLs', () => {
      expect(validateSafeRichTextUrl('https://example.com/doc')).toBe('https://example.com/doc');
      expect(validateSafeRichTextUrl('http://example.com')).toBe('http://example.com/');
      expect(validateSafeRichTextUrl('mailto:studio@example.com')).toBe('mailto:studio@example.com');
      expect(validateSafeRichTextUrl('javascript:alert(1)')).toBeNull();
      expect(validateSafeRichTextUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
      expect(validateSafeRichTextUrl('   ')).toBeNull();
    });

    it('strips rich text to readable plain text', () => {
      const plain = stripRichTextToPlainText('<h2>Brief</h2><p>Line 1<br />Line 2</p>');
      expect(plain).toContain('Brief');
      expect(plain).toContain('Line 1');
      expect(plain).toContain('Line 2');
    });
  });

  describe('About read collapse behaviour (Product §8.1; UX §21.3)', () => {
    it('displays short About content in full and collapses long content', () => {
      expect(shouldCollapseAboutContent('')).toBe(false);
      expect(shouldCollapseAboutContent('<p>Short project summary.</p>')).toBe(false);

      const longBody = `<p>${'A'.repeat(ABOUT_COLLAPSE_CHAR_THRESHOLD + 25)}</p>`;
      expect(shouldCollapseAboutContent(longBody)).toBe(true);

      const multiLine = Array.from({ length: 8 }, (_, i) => `<p>Paragraph ${i + 1}</p>`).join('');
      expect(shouldCollapseAboutContent(multiLine)).toBe(true);
    });
  });

  describe('Untitled draft and Note Title rules (T-NOTE-01; Product §9; UX §31.2)', () => {
    it('treats an untouched new Note editor as untouched with no leave prompt', () => {
      const res = evaluateNoteDraftState({ isExistingNote: false, title: '   ', content: '' });
      expect(res.status).toBe('untouched');
      expect(res.canPersistShared).toBe(false);
      expect(res.canCommitAttachmentUpload).toBe(false);
      expect(res.shouldPromptOnLeave).toBe(false);
    });

    it('treats substantive content without Title as untitled draft that prompts and blocks upload', () => {
      const res = evaluateNoteDraftState({
        isExistingNote: false,
        title: '',
        content: '<p>Site drainage notes from walkthrough</p>'
      });
      expect(res.status).toBe('untitled_substantive');
      expect(res.canPersistShared).toBe(false);
      expect(res.canCommitAttachmentUpload).toBe(false);
      expect(res.shouldPromptOnLeave).toBe(true);
      expect(res.promptMessage).toBe('Add a title to save this Note');
    });

    it('allows durable creation and attachment upload once a valid nonblank Title is entered', () => {
      const res = evaluateNoteDraftState({
        isExistingNote: false,
        title: 'Site Walkthrough',
        content: ''
      });
      expect(res.status).toBe('valid_titled');
      expect(res.canPersistShared).toBe(true);
      expect(res.canCommitAttachmentUpload).toBe(true);
      expect(res.shouldPromptOnLeave).toBe(false);
    });

    it('blocks syncing a cleared Title on an existing Note without deleting it', () => {
      const res = evaluateNoteDraftState({
        isExistingNote: true,
        title: '   ',
        content: '<p>Updated body</p>'
      });
      expect(res.status).toBe('invalid_cleared_existing_title');
      expect(res.canPersistShared).toBe(false);
      expect(res.canCommitAttachmentUpload).toBe(false);
      expect(res.shouldPromptOnLeave).toBe(true);
    });
  });

  describe('Project Notes preview, sorting and filtering (Product §9; UX §31.1)', () => {
    const sampleNotes: ProjectNoteSummary[] = [
      {
        id: 'n1',
        projectId: 'p1',
        title: 'Zebra Spec',
        content: '',
        categoryId: 'c-site',
        categoryName: 'Site',
        lifecycle: 'active',
        rowRevision: 1,
        updatedAt: '2026-10-10T10:00:00.000Z'
      },
      {
        id: 'n2',
        projectId: 'p1',
        title: 'Acoustic Study',
        content: '',
        categoryId: 'c-design',
        categoryName: 'Design',
        lifecycle: 'active',
        rowRevision: 1,
        updatedAt: '2026-10-20T10:00:00.000Z'
      },
      {
        id: 'n3',
        projectId: 'p1',
        title: 'Client Preferences',
        content: '',
        categoryId: null,
        categoryName: null,
        lifecycle: 'active',
        rowRevision: 1,
        updatedAt: '2026-10-25T10:00:00.000Z'
      },
      {
        id: 'n4',
        projectId: 'p1',
        title: 'Facade Concept',
        content: '',
        categoryId: 'c-design',
        categoryName: 'Design',
        lifecycle: 'active',
        rowRevision: 1,
        updatedAt: '2026-10-26T10:00:00.000Z'
      },
      {
        id: 'n5',
        projectId: 'p1',
        title: 'Permit Checklist',
        content: '',
        categoryId: 'c-site',
        categoryName: 'Site',
        lifecycle: 'active',
        rowRevision: 1,
        updatedAt: '2026-10-22T10:00:00.000Z'
      },
      {
        id: 'n6',
        projectId: 'p1',
        title: 'Old Memo',
        content: '',
        categoryId: null,
        categoryName: null,
        lifecycle: 'active',
        rowRevision: 1,
        updatedAt: '2026-10-01T10:00:00.000Z'
      },
      {
        id: 'n7',
        projectId: 'p1',
        title: 'Trashed Note',
        content: '',
        categoryId: 'c-design',
        categoryName: 'Design',
        lifecycle: 'trashed',
        rowRevision: 1,
        updatedAt: '2026-10-29T10:00:00.000Z'
      }
    ];

    it('selects up to 5 newest active Notes across all Categories (including uncategorised) for Overview preview', () => {
      const preview = selectOverviewNotesPreview(sampleNotes);
      expect(preview).toHaveLength(5);
      expect(preview.map((n) => n.id)).toEqual(['n4', 'n3', 'n5', 'n2', 'n1']);
    });

    it('sorts by Last edited newest first, Name A-Z, and Category A-Z with uncategorised last', () => {
      const active = filterProjectNotes(sampleNotes, 'all', 'active');

      const byLastEdited = sortProjectNotes(active, 'last_edited_desc');
      expect(byLastEdited.map((n) => n.id)).toEqual(['n4', 'n3', 'n5', 'n2', 'n1', 'n6']);

      const byName = sortProjectNotes(active, 'name_asc');
      expect(byName.map((n) => n.title)).toEqual([
        'Acoustic Study',
        'Client Preferences',
        'Facade Concept',
        'Old Memo',
        'Permit Checklist',
        'Zebra Spec'
      ]);

      // Category A-Z: Design (newest first: n4, n2), then Site (newest first: n5, n1), then uncategorised (newest first: n3, n6)
      const byCategory = sortProjectNotes(active, 'category_asc');
      expect(byCategory.map((n) => n.id)).toEqual(['n4', 'n2', 'n5', 'n1', 'n3', 'n6']);
    });

    it('filters by All Notes, Uncategorised, and specific Category', () => {
      expect(filterProjectNotes(sampleNotes, 'all', 'active')).toHaveLength(6);
      expect(filterProjectNotes(sampleNotes, 'uncategorised', 'active').map((n) => n.id)).toEqual(['n3', 'n6']);
      expect(filterProjectNotes(sampleNotes, 'c-design', 'active').map((n) => n.id)).toEqual(['n2', 'n4']);
    });
  });

  describe('Overview Project Documents preview ordering and separation (T-DOC-02; Product §§8.1, 13; UX §32.3)', () => {
    it('shows up to 5 top-level project_documents entries, folders A-Z first then files A-Z, never mirroring Work Space', () => {
      const entries: OverviewDocumentEntryInput[] = [
        // Work Space entry MUST NEVER appear in Project Documents preview
        {
          inclusionId: 'ws-1',
          physicalIdentityId: 'p-ws-1',
          connectionId: 'c1',
          connectionDisplayName: 'Studio NAS',
          providerKind: 'nas_smb',
          sectionScope: 'work_space',
          displayName: '00_WorkSpace_Drawing.dwg',
          isDirectory: false,
          isFolderRoot: false,
          relativePath: '00_WorkSpace_Drawing.dwg',
          parentRelativePath: '',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Studio NAS/00_WorkSpace_Drawing.dwg'
        },
        // Nested child inside a folder MUST NOT appear at top level
        {
          inclusionId: 'doc-child',
          physicalIdentityId: 'p-child',
          connectionId: 'c1',
          connectionDisplayName: 'Studio NAS',
          providerKind: 'nas_smb',
          sectionScope: 'project_documents',
          displayName: 'Nested.pdf',
          isDirectory: false,
          isFolderRoot: false,
          relativePath: 'Contracts/Nested.pdf',
          parentRelativePath: 'Contracts',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Studio NAS/Contracts/Nested.pdf'
        },
        // Root files
        {
          inclusionId: 'doc-f-z',
          physicalIdentityId: 'p-fz',
          connectionId: 'c1',
          connectionDisplayName: 'Studio NAS',
          providerKind: 'nas_smb',
          sectionScope: 'project_documents',
          displayName: 'Zoning.pdf',
          isDirectory: false,
          isFolderRoot: false,
          relativePath: 'Zoning.pdf',
          parentRelativePath: '',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Studio NAS/Zoning.pdf'
        },
        {
          inclusionId: 'doc-f-b1',
          physicalIdentityId: 'p-fb1',
          connectionId: 'c1',
          connectionDisplayName: 'Studio NAS',
          providerKind: 'nas_smb',
          sectionScope: 'project_documents',
          displayName: 'Brief.pdf',
          isDirectory: false,
          isFolderRoot: false,
          relativePath: 'Brief.pdf',
          parentRelativePath: '',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Studio NAS/Brief.pdf'
        },
        {
          inclusionId: 'doc-f-b2',
          physicalIdentityId: 'p-fb2',
          connectionId: 'c2',
          connectionDisplayName: 'Google Drive',
          providerKind: 'google_drive',
          sectionScope: 'project_documents',
          displayName: 'Brief.pdf',
          isDirectory: false,
          isFolderRoot: false,
          relativePath: 'Brief.pdf',
          parentRelativePath: '',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Google Drive/Brief.pdf'
        },
        // Folders (out of alphabetical order)
        {
          inclusionId: 'doc-d-c',
          physicalIdentityId: 'p-dc',
          connectionId: 'c1',
          connectionDisplayName: 'Studio NAS',
          providerKind: 'nas_smb',
          sectionScope: 'project_documents',
          displayName: 'Contracts',
          isDirectory: true,
          isFolderRoot: true,
          relativePath: 'Contracts',
          parentRelativePath: '',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Studio NAS/Contracts'
        },
        {
          inclusionId: 'doc-d-a',
          physicalIdentityId: 'p-da',
          connectionId: 'c1',
          connectionDisplayName: 'Studio NAS',
          providerKind: 'nas_smb',
          sectionScope: 'project_documents',
          displayName: 'Approvals',
          isDirectory: true,
          isFolderRoot: true,
          relativePath: 'Approvals',
          parentRelativePath: '',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Studio NAS/Approvals'
        },
        {
          inclusionId: 'doc-d-p',
          physicalIdentityId: 'p-dp',
          connectionId: 'c2',
          connectionDisplayName: 'Google Drive',
          providerKind: 'google_drive',
          sectionScope: 'project_documents',
          displayName: 'Permits',
          isDirectory: true,
          isFolderRoot: true,
          relativePath: 'Permits',
          parentRelativePath: '',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false,
          storageLocationLabel: 'Google Drive/Permits'
        }
      ];

      const preview = selectOverviewDocumentsPreview(entries);
      expect(preview).toHaveLength(5);
      // Folders A-Z first: Approvals, Contracts, Permits; then files A-Z: Brief.pdf (Google Drive), Brief.pdf (Studio NAS)
      expect(preview.map((e) => `${e.isDirectory ? 'DIR' : 'FILE'}:${e.displayName}`)).toEqual([
        'DIR:Approvals',
        'DIR:Contracts',
        'DIR:Permits',
        'FILE:Brief.pdf',
        'FILE:Brief.pdf'
      ]);
      expect(preview[3]!.hasDuplicateName).toBe(true);
      expect(preview[4]!.hasDuplicateName).toBe(true);
      expect(preview.some((e) => e.displayName.includes('WorkSpace'))).toBe(false);
    });
  });

  describe('Attachment collaborator warning (Product §9; UX §31.3)', () => {
    it('warns for local device storage and personal connections without blocking shared org connections', () => {
      expect(evaluateAttachmentCollaboratorWarning({ providerKind: 'local_fs' })).toContain('on your computer. Colleagues see its name, but may not be able to open it');
      expect(
        evaluateAttachmentCollaboratorWarning({ providerKind: 'google_drive', scopeOwnership: 'personal' })
      ).toContain('in your own storage. Colleagues see its name, but may not be able to open it');
      expect(
        evaluateAttachmentCollaboratorWarning({ providerKind: 'nas_smb', scopeOwnership: 'organisation' })
      ).toBeNull();
    });
  });
});
