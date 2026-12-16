import { CustomPanels, MoveHandle } from '../components/CustomPanels';
import { useItemDrag } from '../components/useItemDrag';
import { anchorPanelEnd, anchorPanelStart } from '../components/anchorPanel';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NotesCategoryFilter,
  NotesSortOption,
  OverviewDocumentPreviewItem,
  evaluateNoteDraftState,
  filterProjectNotes,
  sanitizeRichTextHtml,
  selectOverviewNotesPreview,
  shouldCollapseAboutContent,
  moveNoteInOrder,
  sortProjectNotes,
  stripRichTextToPlainText
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog, PopoverMenu } from '../components/Overlays';
import {
  OverviewNoteAttachmentItem,
  OverviewNoteCategoryItem,
  OverviewNoteItem,
  OverviewSubView,
  ProjectOverviewViewProps,
  SaveSyncStatus
} from './OverviewTypes';
import { RichTextEditor, RichTextView } from './RichTextEditor';

function formatSubduedDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function saveStatusLabel(status: SaveSyncStatus, customMessage?: string | null): {
  text: string;
  tone: 'neutral' | 'success' | 'warning' | 'danger';
} | null {
  if (customMessage) {
    const tone =
      status === 'conflict' || status === 'held_revoked' || status === 'held_restricted'
        ? 'danger'
        : status === 'retryable_failure' || status === 'saved_local'
          ? 'warning'
          : 'neutral';
    return { text: customMessage, tone };
  }
  switch (status) {
    case 'saving_local':
      return { text: 'Saving locally…', tone: 'neutral' };
    case 'saved_local':
      return { text: 'Saved locally', tone: 'warning' };
    case 'syncing':
      return { text: 'Syncing…', tone: 'neutral' };
    case 'synced':
      return { text: 'Saved', tone: 'success' };
    case 'retryable_failure':
      return { text: 'Saved locally — sync failed, will retry', tone: 'warning' };
    case 'conflict':
      return { text: 'Conflict — review changes', tone: 'danger' };
    case 'held_revoked':
      return { text: 'Permission changed — local draft protected', tone: 'danger' };
    case 'held_restricted':
      return { text: 'Read-only — local draft protected', tone: 'warning' };
    default:
      return null;
  }
}

/**
 * Phase 08 — Project Overview Knowledge Base, About & Full Project Notes Experience.
 * Authority: Product §§8.1, 9, 13, 22.2–24; UX §§14.1, 20C, 21.3, 29, 31–32.
 */
export const ProjectOverviewView: React.FC<ProjectOverviewViewProps> = ({
  loadState = 'ready',
  onReload,
  projectId,
  projectLifecycle,
  effectiveAccess,
  orgRestricted,
  aboutContent,
  aboutRevision,
  aboutSaveStatus,
  aboutStatusMessage,
  onAutosaveAbout,
  notes,
  trashedNotes,
  categories,
  preferences,
  noteSaveStatus,
  noteStatusMessage,
  untitledDraft,
  onSaveUntitledDraft,
  onCreateNote,
  onUpdateNote,
  onTrashNote,
  onRestoreNote,
  onLoadTrashedNotes,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onUpdatePreferences,
  onLoadNotesOrder,
  onSaveNotesOrder,
  attachmentsByNoteId,
  onLoadNoteAttachments,
  linkableFiles,
  storageDestinations,
  attachmentDefault,
  onLinkExistingAttachment,
  onUploadNewAttachment,
  onRemoveAttachment,
  onOpenAttachment,
  documentsPreview,
  allDocumentsEntries,
  onOpenDocumentFile,
  renderDocumentsBrowser,
  conflicts,
  onResolveConflict,
  initialCategoryFilter = 'all'
}) => {
  const canEdit =
    (effectiveAccess === 'edit' || effectiveAccess === 'full') &&
    projectLifecycle === 'active' &&
    !orgRestricted;

  // Navigation & preserved origin state
  const [subView, setSubView] = useState<OverviewSubView>('overview');
  const [noteOrigin, setNoteOrigin] = useState<'overview' | 'notes_list'>('overview');
  const [categoryFilter, setCategoryFilter] = useState<NotesCategoryFilter>(initialCategoryFilter);
  const [showingRecentlyDeleted, setShowingRecentlyDeleted] = useState(false);
  const [focusedDocumentsFolder, setFocusedDocumentsFolder] = useState<string | null>(null);
  const savedScrollYRef = useRef<number>(0);

  // About state
  const [aboutEditing, setAboutEditing] = useState(false);
  const [aboutDraft, setAboutDraft] = useState(aboutContent);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const aboutAutosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aboutLastRevisionRef = useRef<number>(aboutRevision);

  useEffect(() => {
    if (!aboutEditing) {
      setAboutDraft(aboutContent);
    }
    aboutLastRevisionRef.current = aboutRevision;
  }, [aboutContent, aboutRevision, aboutEditing]);

  // Reset sub-view when switching projects
  useEffect(() => {
    setSubView('overview');
    setAboutEditing(false);
    setAboutExpanded(false);
    setCategoryFilter('all');
    setShowingRecentlyDeleted(false);
    setFocusedDocumentsFolder(null);
  }, [projectId]);

  // Note Editor state
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [isExistingNote, setIsExistingNote] = useState(false);
  const [editorTitle, setEditorTitle] = useState('');
  const [lastValidTitle, setLastValidTitle] = useState('');
  const [editorContent, setEditorContent] = useState('');
  const [editorCategoryId, setEditorCategoryId] = useState<string | null>(null);
  const [editorRevision, setEditorRevision] = useState(0);
  const [editorValidationError, setEditorValidationError] = useState<string | null>(null);
  const noteAutosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  // The Note state last saved or opened, so leaving or blurring an unchanged Note queues no save.
  const persistedNoteRef = useRef('');

  // Modals & menus
  const [untitledLeavePromptOpen, setUntitledLeavePromptOpen] = useState(false);
  const [deleteNoteConfirmOpen, setDeleteNoteConfirmOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategoryInList, setAddingCategoryInList] = useState(false);
  const [addingCategoryInEditor, setAddingCategoryInEditor] = useState(false);
  const [renamingCategory, setRenamingCategory] = useState<{ id: string; name: string } | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<OverviewNoteCategoryItem | null>(null);

  // Attachment UI state
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploadFileNames, setUploadFileNames] = useState<string[]>([]);
  const [uploadSelectedConnId, setUploadSelectedConnId] = useState<string>(
    attachmentDefault?.connectionId ?? storageDestinations[0]?.connectionId ?? ''
  );
  const [uploadDestPath, setUploadDestPath] = useState<string>(
    attachmentDefault?.destinationRelativePath ?? ''
  );
  const [uploadRememberDefault, setUploadRememberDefault] = useState(false);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  useEffect(() => {
    if (attachmentDefault && !uploadSelectedConnId) {
      setUploadSelectedConnId(attachmentDefault.connectionId);
      setUploadDestPath(attachmentDefault.destinationRelativePath);
    } else if (!uploadSelectedConnId && storageDestinations.length > 0) {
      setUploadSelectedConnId(storageDestinations[0]!.connectionId);
    }
  }, [attachmentDefault, storageDestinations, uploadSelectedConnId]);

  // Derived lists
  const notesPreview = useMemo(() => selectOverviewNotesPreview(notes, 5), [notes]);
  const manual = preferences.sortBy === 'manual';
  const [notesOrder, setNotesOrder] = useState<{ projectId: string; ids: string[] } | null>(null);
  const [notesOrderError, setNotesOrderError] = useState<string | null>(null);
  const loadNotesOrder = useRef(onLoadNotesOrder);
  loadNotesOrder.current = onLoadNotesOrder;
  useEffect(() => {
    const load = loadNotesOrder.current;
    if (!manual || !load) return;
    let current = true;
    setNotesOrderError(null);
    load().then(
      (ids) => { if (current) setNotesOrder({ projectId, ids }); },
      () => { if (current) setNotesOrderError('Your Notes order could not be loaded. Notes are shown newest first.'); }
    );
    return () => { current = false; };
  }, [manual, projectId]);
  const savedOrder = useMemo(() => (notesOrder?.projectId === projectId ? notesOrder.ids : []), [notesOrder, projectId]);
  const filteredAndSortedNotes = useMemo(() => {
    const filtered = filterProjectNotes(notes, categoryFilter, 'active');
    return sortProjectNotes(filtered, preferences.sortBy, savedOrder);
  }, [notes, categoryFilter, preferences.sortBy, savedOrder]);
  const canReorderNotes = manual && Boolean(onSaveNotesOrder) && notesOrder?.projectId === projectId && filteredAndSortedNotes.length > 1;
  const noteDrag = useItemDrag<string>();
  /** Moves a Note to another Note's place in the full order, so a Category filter never loses the hidden Notes' places. */
  const moveNote = (noteId: string, targetId: string) => {
    const everyNote = sortProjectNotes(filterProjectNotes(notes, 'all', 'active'), 'manual', savedOrder).map((n) => n.id);
    const ids = moveNoteInOrder(everyNote, noteId, targetId);
    const previous = notesOrder;
    setNotesOrder({ projectId, ids });
    setNotesOrderError(null);
    void onSaveNotesOrder!(ids).catch(() => {
      setNotesOrder(previous);
      setNotesOrderError('The new Notes order could not be saved. Try again.');
    });
  };

  const activeCategoryLabel = useMemo(() => {
    if (categoryFilter === 'all') return 'All Notes';
    if (categoryFilter === 'uncategorised') return 'Uncategorised';
    return categories.find((c) => c.id === categoryFilter)?.name ?? 'All Notes';
  }, [categoryFilter, categories]);

  const activeNoteAttachments: OverviewNoteAttachmentItem[] = activeNoteId
    ? (attachmentsByNoteId[activeNoteId] ?? [])
    : [];

  // About autosave handler
  const flushAboutAutosave = useCallback(
    (htmlToSave: string) => {
      if (aboutAutosaveTimerRef.current) {
        clearTimeout(aboutAutosaveTimerRef.current);
        aboutAutosaveTimerRef.current = null;
      }
      if (!canEdit) return;
      const sanitized = sanitizeRichTextHtml(htmlToSave);
      if (sanitized !== sanitizeRichTextHtml(aboutContent)) {
        void onAutosaveAbout(sanitized, aboutLastRevisionRef.current);
      }
    },
    [canEdit, aboutContent, onAutosaveAbout]
  );

  const handleAboutChange = (nextHtml: string) => {
    setAboutDraft(nextHtml);
    if (!canEdit) return;
    if (aboutAutosaveTimerRef.current) {
      clearTimeout(aboutAutosaveTimerRef.current);
    }
    aboutAutosaveTimerRef.current = setTimeout(() => {
      void onAutosaveAbout(sanitizeRichTextHtml(nextHtml), aboutLastRevisionRef.current);
    }, 400);
  };

  const handleAboutDone = () => {
    flushAboutAutosave(aboutDraft);
    setAboutEditing(false);
  };

  // Note persistence / autosave
  const persistNoteState = useCallback(
    async (params: {
      noteId: string;
      existing: boolean;
      title: string;
      content: string;
      categoryId: string | null;
      revision: number;
    }) => {
      if (!canEdit) return;
      const snapshot = JSON.stringify([params.noteId, params.title.trim(), params.content, params.categoryId]);
      if (snapshot === persistedNoteRef.current) return;
      const evalRes = evaluateNoteDraftState({
        isExistingNote: params.existing,
        title: params.title,
        content: params.content
      });

      if (evalRes.status === 'untouched') {
        onSaveUntitledDraft(null);
        setEditorValidationError(null);
        return;
      }

      if (evalRes.status === 'untitled_substantive') {
        onSaveUntitledDraft({
          draftId: params.noteId,
          projectId,
          content: params.content,
          categoryId: params.categoryId,
          updatedAt: new Date().toISOString()
        });
        setEditorValidationError(null);
        return;
      }

      if (evalRes.status === 'invalid_cleared_existing_title') {
        setEditorValidationError(
          `Title cannot be blank. Last valid saved title ("${lastValidTitle}") is preserved and invalid sync is blocked.`
        );
        return;
      }

      // Valid titled Note!
      setEditorValidationError(null);
      persistedNoteRef.current = snapshot;
      const trimmedTitle = params.title.trim();
      if (!params.existing) {
        const created = await onCreateNote({
          id: params.noteId,
          title: trimmedTitle,
          content: sanitizeRichTextHtml(params.content),
          categoryId: params.categoryId
        });
        if (created) {
          setIsExistingNote(true);
          setLastValidTitle(created.title);
          setEditorRevision(created.rowRevision);
          onSaveUntitledDraft(null);
        }
      } else {
        const updated = await onUpdateNote({
          noteId: params.noteId,
          title: trimmedTitle,
          content: sanitizeRichTextHtml(params.content),
          categoryId: params.categoryId,
          expectedRevision: params.revision
        });
        if (updated) {
          setLastValidTitle(updated.title);
          setEditorRevision(updated.rowRevision);
        }
      }
    },
    [canEdit, lastValidTitle, onCreateNote, onSaveUntitledDraft, onUpdateNote, projectId]
  );

  const scheduleNoteAutosave = (next: {
    title: string;
    content: string;
    categoryId: string | null;
  }) => {
    if (!activeNoteId || !canEdit) return;
    if (noteAutosaveTimerRef.current) {
      clearTimeout(noteAutosaveTimerRef.current);
    }
    const evalRes = evaluateNoteDraftState({
      isExistingNote,
      title: next.title,
      content: next.content
    });
    if (evalRes.status === 'untitled_substantive') {
      // Save untitled local draft immediately so reload/crash never loses it
      onSaveUntitledDraft({
        draftId: activeNoteId,
        projectId,
        content: next.content,
        categoryId: next.categoryId,
        updatedAt: new Date().toISOString()
      });
      return;
    }
    if (evalRes.status === 'invalid_cleared_existing_title') {
      setEditorValidationError(
        `Title cannot be blank. Last valid saved title ("${lastValidTitle}") is preserved and invalid sync is blocked.`
      );
      return;
    }
    setEditorValidationError(null);
    noteAutosaveTimerRef.current = setTimeout(() => {
      void persistNoteState({
        noteId: activeNoteId,
        existing: isExistingNote,
        title: next.title,
        content: next.content,
        categoryId: next.categoryId,
        revision: editorRevision
      });
    }, 350);
  };

  // Open Note Editor helpers
  const openNewNoteEditor = (origin: 'overview' | 'notes_list') => {
    savedScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
    setNoteOrigin(origin);

    // Preselect Category when opened from a specific Category-filtered list (Product §9)
    const preselectedCategoryId =
      origin === 'notes_list' && categoryFilter !== 'all' && categoryFilter !== 'uncategorised'
        ? categoryFilter
        : null;

    // Recover existing untitled draft for this project if present
    if (untitledDraft && untitledDraft.projectId === projectId) {
      setActiveNoteId(untitledDraft.draftId);
      setIsExistingNote(false);
      setEditorTitle('');
      setLastValidTitle('');
      setEditorContent(untitledDraft.content);
      setEditorCategoryId(untitledDraft.categoryId ?? preselectedCategoryId);
      setEditorRevision(0);
    } else {
      setActiveNoteId(crypto.randomUUID());
      setIsExistingNote(false);
      setEditorTitle('');
      setLastValidTitle('');
      setEditorContent('');
      setEditorCategoryId(preselectedCategoryId);
      setEditorRevision(0);
    }
    setEditorValidationError(null);
    setUploadStatusMsg(null);
    setSubView('note_editor');
  };

  const openExistingNote = (note: OverviewNoteItem, origin: 'overview' | 'notes_list') => {
    savedScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
    setNoteOrigin(origin);
    setActiveNoteId(note.id);
    setIsExistingNote(true);
    setEditorTitle(note.title);
    setLastValidTitle(note.title);
    setEditorContent(note.content);
    setEditorCategoryId(note.categoryId);
    setEditorRevision(note.rowRevision);
    persistedNoteRef.current = JSON.stringify([note.id, note.title.trim(), note.content, note.categoryId]);
    setEditorValidationError(null);
    setUploadStatusMsg(null);
    setSubView('note_editor');
    void onLoadNoteAttachments(note.id);
  };

  const leaveNoteEditor = () => {
    if (noteAutosaveTimerRef.current) {
      clearTimeout(noteAutosaveTimerRef.current);
      noteAutosaveTimerRef.current = null;
    }

    const evalRes = evaluateNoteDraftState({
      isExistingNote,
      title: editorTitle,
      content: editorContent
    });

    if (evalRes.status === 'untitled_substantive') {
      setUntitledLeavePromptOpen(true);
      return;
    }

    if (evalRes.status === 'invalid_cleared_existing_title') {
      // Restore last valid saved title on leave without deleting the Note
      setEditorTitle(lastValidTitle);
      setEditorValidationError(null);
    } else if (evalRes.status === 'valid_titled' && activeNoteId && canEdit) {
      void persistNoteState({
        noteId: activeNoteId,
        existing: isExistingNote,
        title: editorTitle,
        content: editorContent,
        categoryId: editorCategoryId,
        revision: editorRevision
      });
    }

    setSubView(noteOrigin);
    if (typeof window !== 'undefined') {
      setTimeout(() => window.scrollTo(0, savedScrollYRef.current), 0);
    }
  };

  const handleCreateCategoryInline = async (context: 'list' | 'editor') => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    const created = await onCreateCategory(trimmed);
    setNewCategoryName('');
    if (context === 'list') {
      setAddingCategoryInList(false);
      // Do NOT force active filter to change when creating a Category from Notes list (Product §9)
    } else {
      setAddingCategoryInEditor(false);
      if (created) {
        setEditorCategoryId(created.id);
        scheduleNoteAutosave({
          title: editorTitle,
          content: editorContent,
          categoryId: created.id
        });
      }
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deletingCategory) return;
    const deletedId = deletingCategory.id;
    await onDeleteCategory(deletedId);
    if (categoryFilter === deletedId) {
      setCategoryFilter('all');
    }
    setDeletingCategory(null);
  };

  const handleConfirmDeleteNote = async () => {
    if (!activeNoteId || !isExistingNote) {
      setDeleteNoteConfirmOpen(false);
      return;
    }
    await onTrashNote(activeNoteId);
    setDeleteNoteConfirmOpen(false);
    setSubView(noteOrigin);
  };

  const handleAttachmentActionGuard = (action: 'link' | 'upload') => {
    setAttachmentMenuOpen(false);
    const evalRes = evaluateNoteDraftState({
      isExistingNote,
      title: editorTitle,
      content: editorContent
    });
    if (!evalRes.canCommitAttachmentUpload || !isExistingNote) {
      setUploadStatusMsg('Add a title to save this Note before attaching or uploading files.');
      titleInputRef.current?.focus();
      return;
    }
    setUploadStatusMsg(null);
    if (action === 'link') {
      setLinkPickerOpen(true);
    } else {
      setUploadFileNames([]);
      setUploadDialogOpen(true);
    }
  };

  const handleCommitUpload = async () => {
    if (!activeNoteId || !isExistingNote) return;
    if (uploadFileNames.length === 0) {
      setUploadStatusMsg('Select at least one file to upload.');
      return;
    }
    if (!uploadSelectedConnId) {
      setUploadStatusMsg('Select an authorised storage destination first.');
      return;
    }
    setUploadBusy(true);
    setUploadStatusMsg('Uploading and verifying transfer…');
    try {
      const res = await onUploadNewAttachment(activeNoteId, {
        files: uploadFileNames.map((name) => ({ name })),
        connectionId: uploadSelectedConnId,
        destinationRelativePath: uploadDestPath.trim(),
        rememberAsProjectDefault: uploadRememberDefault
      });
      if (res.ok) {
        setUploadDialogOpen(false);
        setUploadFileNames([]);
        setUploadStatusMsg(null);
      } else {
        setUploadStatusMsg(
          res.error ?? 'Upload destination failed. Your Note is preserved — choose another destination.'
        );
      }
    } finally {
      setUploadBusy(false);
    }
  };

  const aboutStatusBadge = saveStatusLabel(aboutSaveStatus, aboutStatusMessage);
  const noteStatusBadge = saveStatusLabel(noteSaveStatus, noteStatusMessage);
  const aboutCanCollapse = shouldCollapseAboutContent(aboutContent);
  const aboutPlainText = stripRichTextToPlainText(aboutContent);

  // Shared Conflict Recovery Panel (About & Notes)
  const renderConflictsPanel = () => {
    if (conflicts.length === 0) return null;
    return (
      <div
        data-testid="sync-conflict-panel"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--cw-space-2)',
          padding: 'var(--cw-space-3)',
          borderRadius: 'var(--cw-radius-md)',
          border: '1px solid var(--cw-status-danger)',
          background: 'var(--cw-bg-subtle)'
        }}
      >
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>Conflicting Changes — Review Required</h3>
        {conflicts.map((c) => {
          const authTitle = typeof c.authoritativeContent.title === 'string' ? c.authoritativeContent.title : null;
          const authBody =
            typeof c.authoritativeContent.content === 'string'
              ? stripRichTextToPlainText(c.authoritativeContent.content)
              : '';
          const localTitle = typeof c.localContent.title === 'string' ? c.localContent.title : null;
          const localBody =
            typeof c.localContent.content === 'string' ? stripRichTextToPlainText(c.localContent.content) : '';
          return (
            <div
              key={c.conflictId}
              style={{
                padding: '10px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-subtle)',
                background: 'var(--cw-bg-surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 600 }}>
                {c.recordKind === 'project_about' ? 'Project About conflict' : 'Project Note conflict'} (Server rev{' '}
                {c.authoritativeRevision})
              </div>
              <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                <strong>Server version:</strong> {authTitle ? `${authTitle} — ` : ''}
                {authBody || '(empty)'}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                <strong>Your local draft:</strong> {localTitle ? `${localTitle} — ` : ''}
                {localBody || '(empty)'}
              </div>
              <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void onResolveConflict(c.conflictId, 'keep_authoritative')}
                >
                  Keep server version
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void onResolveConflict(c.conflictId, 'apply_local')}
                >
                  Apply my local draft
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // =========================================================================
  // SUB-VIEW: FULL MAIN NOTE EDITOR (within Overview)
  // =========================================================================
  useWorkspaceShortcut(
    'createNote',
    canEdit && (subView === 'overview' || (subView === 'notes_list' && !showingRecentlyDeleted)),
    () => openNewNoteEditor(subView === 'notes_list' ? 'notes_list' : 'overview')
  );

  if (subView === 'note_editor') {
    const selectedDestObj = storageDestinations.find((d) => d.connectionId === uploadSelectedConnId);
    const destCollaboratorWarning =
      selectedDestObj?.providerKind === 'local_fs'
        ? 'Local device storage may not be accessible to other Project collaborators.'
        : selectedDestObj?.scopeOwnership === 'personal'
          ? 'Personal storage connection may not be accessible to other Project collaborators.'
          : null;

    return (
      <div
        data-testid="project-note-editor-view"
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
      >
        {/* Editor top bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 'var(--cw-space-2)'
          }}
        >
          <Button
            variant="ghost"
            size="sm"
            data-testid="back-to-notes-btn"
            onClick={leaveNoteEditor}
          >
            ← Back to Notes
          </Button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
            {noteStatusBadge ? (
              <StatusPill tone={noteStatusBadge.tone} data-testid="note-save-status">
                {noteStatusBadge.text}
              </StatusPill>
            ) : null}
            {canEdit && isExistingNote ? (
              <PopoverMenu
                triggerLabel="⋯"
                ariaLabel="Note actions"
                items={[
                  {
                    id: 'delete-note',
                    label: 'Delete Note',
                    danger: true,
                    onSelect: () => setDeleteNoteConfirmOpen(true)
                  }
                ]}
              />
            ) : null}
          </div>
        </div>

        {renderConflictsPanel()}

        {editorValidationError ? (
          <div
            role="alert"
            data-testid="note-validation-error"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-status-warning)',
              background: 'var(--cw-bg-subtle)',
              fontSize: '13px',
              color: 'var(--cw-text-primary)'
            }}
          >
            {editorValidationError}
          </div>
        ) : null}

        {/* Note main surface */}
        <div
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-4)'
          }}
        >
          {/* Title */}
          <div>
            <input
              ref={titleInputRef}
              type="text"
              aria-label="Note Title"
              data-testid="note-title-input"
              placeholder="Untitled Note"
              value={editorTitle}
              readOnly={!canEdit}
              onChange={(e) => {
                const nextTitle = e.target.value;
                setEditorTitle(nextTitle);
                scheduleNoteAutosave({
                  title: nextTitle,
                  content: editorContent,
                  categoryId: editorCategoryId
                });
              }}
              onBlur={() => {
                if (activeNoteId && canEdit) {
                  void persistNoteState({
                    noteId: activeNoteId,
                    existing: isExistingNote,
                    title: editorTitle,
                    content: editorContent,
                    categoryId: editorCategoryId,
                    revision: editorRevision
                  });
                }
              }}
              style={{
                width: '100%',
                border: 'none',
                borderBottom: '1px solid var(--cw-border-subtle)',
                padding: '6px 0',
                fontSize: '20px',
                fontWeight: 600,
                background: 'transparent',
                color: 'var(--cw-text-primary)',
                outline: 'none'
              }}
            />
          </div>

          {/* Category selector */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
            <label
              htmlFor="cw-note-category-select"
              style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', fontWeight: 500 }}
            >
              Category:
            </label>
            <select
              id="cw-note-category-select"
              data-testid="note-category-select"
              disabled={!canEdit}
              value={editorCategoryId ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__new__') {
                  setAddingCategoryInEditor(true);
                  return;
                }
                const nextCat = val || null;
                setEditorCategoryId(nextCat);
                scheduleNoteAutosave({
                  title: editorTitle,
                  content: editorContent,
                  categoryId: nextCat
                });
              }}
              style={{
                padding: '4px 8px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)',
                background: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)',
                font: 'inherit',
                fontSize: '13px'
              }}
            >
              <option value="">None</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
              {canEdit ? <option value="__new__">+ New Category</option> : null}
            </select>

            {addingCategoryInEditor && canEdit ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="text"
                  aria-label="New Category name"
                  placeholder="Category name"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateCategoryInline('editor');
                    if (e.key === 'Escape') setAddingCategoryInEditor(false);
                  }}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 'var(--cw-radius-sm)',
                    border: '1px solid var(--cw-border-strong)',
                    fontSize: '13px'
                  }}
                />
                <Button size="sm" variant="primary" onClick={() => void handleCreateCategoryInline('editor')}>
                  Add
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAddingCategoryInEditor(false)}>
                  Cancel
                </Button>
              </div>
            ) : null}
          </div>

          {/* Rich-text Content */}
          {canEdit ? (
            <RichTextEditor
              ariaLabel="Note Content"
              testId="note-content-editor"
              placeholder="Write project notes, decisions, or context…"
              value={editorContent}
              onChange={(nextHtml) => {
                setEditorContent(nextHtml);
                scheduleNoteAutosave({
                  title: editorTitle,
                  content: nextHtml,
                  categoryId: editorCategoryId
                });
              }}
              onBlur={() => {
                if (activeNoteId && canEdit) {
                  void persistNoteState({
                    noteId: activeNoteId,
                    existing: isExistingNote,
                    title: editorTitle,
                    content: editorContent,
                    categoryId: editorCategoryId,
                    revision: editorRevision
                  });
                }
              }}
              minHeightPx={180}
            />
          ) : (
            <div style={{ padding: '8px 0' }}>
              {stripRichTextToPlainText(editorContent) ? (
                <RichTextView html={editorContent} testId="note-content-readonly" />
              ) : (
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                  This Note has no content yet.
                </p>
              )}
            </div>
          )}

          {/* Separate Attachments section underneath Note Content */}
          <section
            aria-label="Attachments"
            data-testid="note-attachments-section"
            style={{
              borderTop: '1px solid var(--cw-border-subtle)',
              paddingTop: 'var(--cw-space-4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--cw-space-3)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>Attachments</h3>
              {canEdit ? (
                <div style={{ position: 'relative' }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    data-testid="add-attachment-btn"
                    onClick={() => setAttachmentMenuOpen((o) => !o)}
                  >
                    + Add Attachment ▾
                  </Button>
                  {attachmentMenuOpen ? (
                    <div
                      ref={anchorPanelEnd}
                      role="menu"
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: '100%',
                        marginTop: '4px',
                        zIndex: 20,
                        minWidth: '180px',
                        background: 'var(--cw-bg-surface)',
                        border: '1px solid var(--cw-border-strong)',
                        borderRadius: 'var(--cw-radius-md)',
                        boxShadow: 'var(--cw-shadow-md)',
                        padding: '4px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px'
                      }}
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        data-testid="link-existing-file-option"
                        onClick={() => handleAttachmentActionGuard('link')}
                      >
                        Link Existing File
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        data-testid="upload-new-file-option"
                        onClick={() => handleAttachmentActionGuard('upload')}
                      >
                        Upload New File
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {uploadStatusMsg ? (
              <div
                role="status"
                data-testid="attachment-status-message"
                style={{ fontSize: '12px', color: 'var(--cw-status-warning)' }}
              >
                {uploadStatusMsg}
              </div>
            ) : null}

            {activeNoteAttachments.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                No attachments linked to this Note.
              </p>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {activeNoteAttachments.map((att) => (
                  <li
                    key={att.id}
                    data-testid={`note-attachment-${att.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--cw-space-2)',
                      padding: '8px 10px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-canvas)'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                      <span style={{ fontSize: '13px', fontWeight: 500 }}>{att.displayName}</span>
                      <span style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                        {att.connectionDisplayName}
                        {att.relativePath ? ` / ${att.relativePath}` : ''} ·{' '}
                        {att.attachmentMode === 'uploaded' ? 'Uploaded' : 'Linked'}
                      </span>
                      {att.collaboratorWarning ? (
                        <span style={{ fontSize: '11px', color: 'var(--cw-status-warning)' }}>
                          {att.collaboratorWarning}
                        </span>
                      ) : null}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {att.availability !== 'available' ? (
                        <StatusPill tone="warning">
                          {att.availability === 'permission_revoked' ? 'Inaccessible' : 'Unavailable'}
                        </StatusPill>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => void onOpenAttachment(att)}>
                          Open
                        </Button>
                      )}
                      {canEdit && activeNoteId ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove ${att.displayName}`}
                          onClick={() => void onRemoveAttachment(activeNoteId, att.id)}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Link Existing File Picker */}
            {linkPickerOpen && activeNoteId ? (
              <div
                data-testid="link-existing-file-picker"
                style={{
                  padding: 'var(--cw-space-3)',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border-strong)',
                  background: 'var(--cw-bg-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--cw-space-2)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '13px' }}>Link Existing File (no copy or move)</strong>
                  <Button size="sm" variant="ghost" onClick={() => setLinkPickerOpen(false)}>
                    Close
                  </Button>
                </div>
                {linkableFiles.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    No accessible files available from connected storage locations yet.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {linkableFiles.map((file) => (
                      <div
                        key={`${file.connectionId}:${file.physicalIdentityId}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '6px 8px',
                          background: 'var(--cw-bg-surface)',
                          borderRadius: 'var(--cw-radius-sm)',
                          border: '1px solid var(--cw-border-subtle)'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 500 }}>{file.displayName}</div>
                          <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                            {file.connectionDisplayName}
                            {file.relativePath ? ` / ${file.relativePath}` : ''}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            await onLinkExistingAttachment(activeNoteId, file);
                            setLinkPickerOpen(false);
                          }}
                        >
                          Link
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {/* Upload New File Dialog */}
            {uploadDialogOpen && activeNoteId ? (
              <div
                data-testid="upload-new-file-dialog"
                style={{
                  padding: 'var(--cw-space-3)',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border-strong)',
                  background: 'var(--cw-bg-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '13px' }}>Upload New File to Customer Storage</strong>
                  <Button size="sm" variant="ghost" onClick={() => setUploadDialogOpen(false)}>
                    Close
                  </Button>
                </div>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                  Select file(s)
                  <input
                    type="file"
                    multiple
                    aria-label="Select files to upload"
                    onChange={(e) => {
                      const list = Array.from(e.target.files ?? []).map((f) => f.name);
                      setUploadFileNames(list);
                    }}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                  Destination storage connection
                  <select
                    aria-label="Destination storage connection"
                    value={uploadSelectedConnId}
                    onChange={(e) => setUploadSelectedConnId(e.target.value)}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: '1px solid var(--cw-border-strong)',
                      background: 'var(--cw-bg-surface)',
                      font: 'inherit'
                    }}
                  >
                    <option value="">Choose storage destination…</option>
                    {storageDestinations.map((dest) => (
                      <option key={dest.connectionId} value={dest.connectionId}>
                        {dest.displayName} ({dest.providerKind})
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                  Destination folder path (optional)
                  <input
                    type="text"
                    placeholder="e.g. Notes/Site Photos"
                    value={uploadDestPath}
                    onChange={(e) => setUploadDestPath(e.target.value)}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: '1px solid var(--cw-border-strong)',
                      background: 'var(--cw-bg-surface)',
                      font: 'inherit'
                    }}
                  />
                </label>

                {destCollaboratorWarning ? (
                  <div style={{ fontSize: '12px', color: 'var(--cw-status-warning)' }}>
                    {destCollaboratorWarning}
                  </div>
                ) : null}

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                  <input
                    type="checkbox"
                    checked={uploadRememberDefault}
                    onChange={(e) => setUploadRememberDefault(e.target.checked)}
                  />
                  Remember as optional default destination for Project Notes
                </label>

                <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={uploadBusy || uploadFileNames.length === 0 || !uploadSelectedConnId}
                    onClick={() => void handleCommitUpload()}
                  >
                    {uploadBusy ? 'Uploading…' : 'Upload & Attach'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setUploadDialogOpen(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        {/* Untitled draft leave prompt: literally "Add a title to save this Note" with Add title / Discard draft */}
        <Dialog
          open={untitledLeavePromptOpen}
          title="Add a title to save this Note"
          onClose={() => {
            setUntitledLeavePromptOpen(false);
            titleInputRef.current?.focus();
          }}
        >
          <p style={{ margin: '0 0 16px', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            This draft has content without a title. Add a title to save it as a shared Note, or discard the draft.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button
              size="sm"
              variant="secondary"
              data-testid="untitled-prompt-add-title-btn"
              onClick={() => {
                setUntitledLeavePromptOpen(false);
                titleInputRef.current?.focus();
              }}
            >
              Add title
            </Button>
            <Button
              size="sm"
              variant="danger"
              data-testid="untitled-prompt-discard-btn"
              onClick={() => {
                setUntitledLeavePromptOpen(false);
                onSaveUntitledDraft(null);
                setSubView(noteOrigin);
              }}
            >
              Discard draft
            </Button>
          </div>
        </Dialog>

        {/* Delete Note confirmation */}
        <ConfirmDialog
          open={deleteNoteConfirmOpen}
          title="Delete Note?"
          consequence="This Note will move to Recently deleted (Trash) and can be restored. Linked or uploaded physical attachment files will not be deleted."
          confirmLabel="Delete Note"
          destructive
          onCancel={() => setDeleteNoteConfirmOpen(false)}
          onConfirm={() => void handleConfirmDeleteNote()}
        />
      </div>
    );
  }

  // =========================================================================
  // SUB-VIEW: FULL PROJECT NOTES LIST (within Overview via View all)
  // =========================================================================
  if (subView === 'notes_list') {
    return (
      <div
        data-testid="project-notes-full-list"
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 'var(--cw-space-2)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Button
              size="sm"
              variant="ghost"
              data-testid="back-to-overview-btn"
              onClick={() => {
                setShowingRecentlyDeleted(false);
                setSubView('overview');
              }}
            >
              ← Overview
            </Button>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
              {showingRecentlyDeleted ? 'Project Notes — Recently deleted' : 'Project Notes'}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
            {!showingRecentlyDeleted && canEdit ? (
              <Button
                size="sm"
                variant="primary"
                data-testid="notes-list-new-note-btn"
                title={workspaceShortcutLabel('createNote')}
                onClick={() => openNewNoteEditor('notes_list')}
              >
                + New Note
              </Button>
            ) : null}
          </div>
        </div>

        {/* Header controls: Categories ▾ · View ▾ · ⋯ */}
        {!showingRecentlyDeleted ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--cw-space-2)'
            }}
          >
            {/* Categories menu */}
            <div style={{ position: 'relative' }}>
              <Button
                size="sm"
                variant="secondary"
                data-testid="notes-categories-menu-btn"
                onClick={() => {
                  setCategoryMenuOpen((o) => !o);
                  setViewMenuOpen(false);
                }}
              >
                Categories: {activeCategoryLabel} ▾
              </Button>
              {categoryMenuOpen ? (
                <div
                  ref={anchorPanelStart}
                  role="menu"
                  data-testid="notes-categories-menu"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '100%',
                    marginTop: '4px',
                    zIndex: 25,
                    minWidth: '240px',
                    background: 'var(--cw-bg-surface)',
                    border: '1px solid var(--cw-border-strong)',
                    borderRadius: 'var(--cw-radius-md)',
                    boxShadow: 'var(--cw-shadow-md)',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <Button
                    size="sm"
                    variant={categoryFilter === 'all' ? 'secondary' : 'ghost'}
                    onClick={() => {
                      setCategoryFilter('all');
                      setCategoryMenuOpen(false);
                    }}
                  >
                    All Notes
                  </Button>
                  <Button
                    size="sm"
                    variant={categoryFilter === 'uncategorised' ? 'secondary' : 'ghost'}
                    onClick={() => {
                      setCategoryFilter('uncategorised');
                      setCategoryMenuOpen(false);
                    }}
                  >
                    Uncategorised
                  </Button>

                  {categories.length > 0 ? (
                    <div style={{ borderTop: '1px solid var(--cw-border-subtle)', margin: '4px 0' }} />
                  ) : null}

                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}
                    >
                      {renamingCategory?.id === cat.id ? (
                        <div style={{ display: 'flex', gap: '4px', flex: 1 }}>
                          <input
                            type="text"
                            aria-label="Rename Category"
                            value={renamingCategory.name}
                            onChange={(e) =>
                              setRenamingCategory({ id: cat.id, name: e.target.value })
                            }
                            style={{ flex: 1, padding: '2px 6px', fontSize: '12px' }}
                          />
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={async () => {
                              if (renamingCategory.name.trim()) {
                                await onRenameCategory(cat.id, renamingCategory.name.trim());
                              }
                              setRenamingCategory(null);
                            }}
                          >
                            Save
                          </Button>
                        </div>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant={categoryFilter === cat.id ? 'secondary' : 'ghost'}
                            onClick={() => {
                              setCategoryFilter(cat.id);
                              setCategoryMenuOpen(false);
                            }}
                          >
                            {cat.name}
                          </Button>
                          {canEdit ? (
                            <div style={{ display: 'flex', gap: '2px' }}>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Rename ${cat.name}`}
                                onClick={() => setRenamingCategory({ id: cat.id, name: cat.name })}
                              >
                                Rename
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Delete ${cat.name}`}
                                onClick={() => {
                                  setDeletingCategory(cat);
                                  setCategoryMenuOpen(false);
                                }}
                              >
                                Delete
                              </Button>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  ))}

                  {canEdit ? (
                    <>
                      <div style={{ borderTop: '1px solid var(--cw-border-subtle)', margin: '4px 0' }} />
                      {addingCategoryInList ? (
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <input
                            type="text"
                            aria-label="New Category name"
                            placeholder="Category name"
                            value={newCategoryName}
                            onChange={(e) => setNewCategoryName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleCreateCategoryInline('list');
                              if (e.key === 'Escape') setAddingCategoryInList(false);
                            }}
                            style={{ flex: 1, padding: '4px 6px', fontSize: '12px' }}
                          />
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void handleCreateCategoryInline('list')}
                          >
                            Add
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          data-testid="new-category-menu-btn"
                          onClick={() => setAddingCategoryInList(true)}
                        >
                          + New Category
                        </Button>
                      )}
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* View ▾ and ⋯ overflow */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <div style={{ position: 'relative' }}>
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="notes-view-menu-btn"
                  onClick={() => {
                    setViewMenuOpen((o) => !o);
                    setCategoryMenuOpen(false);
                  }}
                >
                  View ▾
                </Button>
                {viewMenuOpen ? (
                  <div
                    ref={anchorPanelEnd}
                    role="menu"
                    data-testid="notes-view-menu"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '100%',
                      marginTop: '4px',
                      zIndex: 25,
                      minWidth: '220px',
                      background: 'var(--cw-bg-surface)',
                      border: '1px solid var(--cw-border-strong)',
                      borderRadius: 'var(--cw-radius-md)',
                      boxShadow: 'var(--cw-shadow-md)',
                      padding: 'var(--cw-space-2)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cw-text-secondary)' }}>
                      Sort
                    </div>
                    {(
                      [
                        { id: 'last_edited_desc', label: 'Last edited — newest first' },
                        { id: 'name_asc', label: 'Name A–Z' },
                        { id: 'category_asc', label: 'Category A–Z' },
                        ...(onSaveNotesOrder ? [{ id: 'manual' as const, label: 'My order' }] : [])
                      ] as Array<{ id: NotesSortOption; label: string }>
                    ).map((opt) => (
                      <Button
                        key={opt.id}
                        size="sm"
                        variant={preferences.sortBy === opt.id ? 'secondary' : 'ghost'}
                        onClick={() => {
                          void onUpdatePreferences({ sortBy: opt.id });
                          setViewMenuOpen(false);
                        }}
                      >
                        {opt.label}
                      </Button>
                    ))}

                    <div style={{ borderTop: '1px solid var(--cw-border-subtle)', margin: '2px 0' }} />
                    <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cw-text-secondary)' }}>
                      Show details
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                      <input
                        type="checkbox"
                        checked={preferences.showCategory}
                        onChange={(e) => void onUpdatePreferences({ showCategory: e.target.checked })}
                      />
                      Category
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                      <input
                        type="checkbox"
                        checked={preferences.showLastEdited}
                        onChange={(e) => void onUpdatePreferences({ showLastEdited: e.target.checked })}
                      />
                      Last edited
                    </label>
                  </div>
                ) : null}
              </div>

              <PopoverMenu
                triggerLabel="⋯"
                ariaLabel="Notes list actions"
                items={[
                  {
                    id: 'recently-deleted',
                    label: 'Recently deleted',
                    onSelect: () => {
                      setShowingRecentlyDeleted(true);
                      void onLoadTrashedNotes();
                    }
                  }
                ]}
              />
            </div>
          </div>
        ) : (
          <div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowingRecentlyDeleted(false)}
            >
              ← Back to All Notes
            </Button>
          </div>
        )}

        {/* Recently deleted list */}
        {showingRecentlyDeleted ? (
          <div
            data-testid="notes-recently-deleted-list"
            style={{
              background: 'var(--cw-bg-surface)',
              border: '1px solid var(--cw-border-subtle)',
              borderRadius: 'var(--cw-radius-lg)',
              padding: 'var(--cw-space-4)'
            }}
          >
            {trashedNotes.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                No recently deleted Notes in this Project.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
                {trashedNotes.map((note) => (
                  <div
                    key={note.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: '1px solid var(--cw-border-subtle)'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 500 }}>{note.title}</div>
                      <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        Deleted {note.trashedAt ? formatSubduedDate(note.trashedAt) : ''}
                      </div>
                    </div>
                    {(effectiveAccess === 'edit' || effectiveAccess === 'full') && !orgRestricted ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={projectLifecycle === 'trashed'}
                        onClick={() => void onRestoreNote(note.id)}
                      >
                        Restore
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Active Notes Table: Name · Category · Last edited */
          <div
            style={{
              background: 'var(--cw-bg-surface)',
              border: '1px solid var(--cw-border-subtle)',
              borderRadius: 'var(--cw-radius-lg)',
              overflow: 'hidden'
            }}
          >
            {notesOrderError ? (
              <div role="alert" style={{ padding: '8px 14px', fontSize: '13px', color: 'var(--cw-danger)' }}>{notesOrderError}</div>
            ) : null}
            {filteredAndSortedNotes.length === 0 ? (
              <div style={{ padding: 'var(--cw-space-5)', textAlign: 'center' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                  No Notes in this view yet.
                </p>
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--cw-border-subtle)', textAlign: 'left' }}>
                    <th style={{ padding: '10px 14px', fontWeight: 600 }}>Name</th>
                    {preferences.showCategory ? (
                      <th style={{ padding: '10px 14px', fontWeight: 600 }}>Category</th>
                    ) : null}
                    {preferences.showLastEdited ? (
                      <th style={{ padding: '10px 14px', fontWeight: 600 }}>Last edited</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {filteredAndSortedNotes.map((note, index) => (
                    <tr
                      key={note.id}
                      data-testid={`notes-list-row-${note.id}`}
                      style={{ borderBottom: '1px solid var(--cw-border-subtle)' }}
                      {...(canReorderNotes ? noteDrag.target(note.id, (dragged) => (dragged[0] !== note.id ? 'move' : null), (dragged) => moveNote(dragged[0]!, note.id)) : {})}
                    >
                      <td style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {canReorderNotes ? (
                          <MoveHandle label={note.title} drag={noteDrag.source(true, () => [note.id])}
                            onMove={(delta) => {
                              const neighbour = filteredAndSortedNotes[index + delta];
                              if (neighbour) moveNote(note.id, neighbour.id);
                            }} />
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openExistingNote(note, 'notes_list')}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            font: 'inherit',
                            fontWeight: 500,
                            color: 'var(--cw-text-primary)',
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          {note.title}
                        </button>
                      </td>
                      {preferences.showCategory ? (
                        <td style={{ padding: '10px 14px', color: 'var(--cw-text-secondary)' }}>
                          {/* Blank Category cells remain blank; never repeat Uncategorised */}
                          {note.categoryName ?? ''}
                        </td>
                      ) : null}
                      {preferences.showLastEdited ? (
                        <td style={{ padding: '10px 14px', color: 'var(--cw-text-secondary)' }}>
                          {formatSubduedDate(note.updatedAt)}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Impact-aware Category Delete Confirmation */}
        <ConfirmDialog
          open={Boolean(deletingCategory)}
          title={`Delete Category "${deletingCategory?.name ?? ''}"?`}
          consequence={
            deletingCategory
              ? `${deletingCategory.noteCount} ${deletingCategory.noteCount === 1 ? 'Note' : 'Notes'} will become uncategorised. All Note bodies, attachments, and physical files are preserved.`
              : ''
          }
          confirmLabel="Delete Category"
          destructive
          onCancel={() => setDeletingCategory(null)}
          onConfirm={() => void handleConfirmDeleteCategory()}
        />
      </div>
    );
  }

  // =========================================================================
  // SUB-VIEW: PROJECT DOCUMENTS FULL BROWSER (within Overview — Phase 09)
  // =========================================================================
  if (subView === 'documents_browser') {
    if (renderDocumentsBrowser) {
      return (
        <>
          {renderDocumentsBrowser({
            focusedFolderPath: focusedDocumentsFolder,
            onClearFocusedFolder: () => setFocusedDocumentsFolder(null),
            onBackToOverview: () => {
              setFocusedDocumentsFolder(null);
              setSubView('overview');
            }
          })}
        </>
      );
    }

    const visibleDocs = focusedDocumentsFolder
      ? allDocumentsEntries.filter(
          (d) =>
            d.relativePath === focusedDocumentsFolder ||
            d.relativePath.startsWith(`${focusedDocumentsFolder}/`)
        )
      : allDocumentsEntries;

    return (
      <div
        data-testid="overview-documents-browser"
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setFocusedDocumentsFolder(null);
              setSubView('overview');
            }}
          >
            ← Overview
          </Button>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
            Project Documents{focusedDocumentsFolder ? ` / ${focusedDocumentsFolder}` : ''}
          </h2>
        </div>

        <div
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-2)'
          }}
        >
          {visibleDocs.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No Project Documents sources connected yet. Full Project Documents source management and browser controls are delivered in Phase 09.
            </p>
          ) : (
            visibleDocs.map((entry) => (
              <div
                key={entry.inclusionId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 'var(--cw-radius-sm)',
                  border: '1px solid var(--cw-border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                  <span aria-hidden="true">{entry.isDirectory ? '📁' : '📄'}</span>
                  <span>{entry.displayName}</span>
                  {entry.storageLocationLabel ? (
                    <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                      {entry.storageLocationLabel}
                    </span>
                  ) : null}
                </div>
                {!entry.isDirectory ? (
                  <Button size="sm" variant="ghost" onClick={() => void onOpenDocumentFile(entry)}>
                    Open
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN OVERVIEW PAGE: EXACTLY THREE SECTIONS (About · Project Notes · Project Documents)
  // =========================================================================
  return (
    <div
      data-testid="project-overview-page"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-5)' }}
    >
      {renderConflictsPanel()}

      <CustomPanels
        layoutKey="project_overview"
        panels={[
          { id: 'about', label: 'About', content: (
      <section
        aria-label="About"
        data-testid="overview-section-about"
        style={{
          background: 'var(--cw-bg-surface)',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          padding: 'var(--cw-space-5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--cw-space-3)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>About</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
            {aboutStatusBadge ? (
              <StatusPill tone={aboutStatusBadge.tone} data-testid="about-save-status">
                {aboutStatusBadge.text}
              </StatusPill>
            ) : null}
            {canEdit && !aboutEditing ? (
              <Button
                size="sm"
                variant="secondary"
                data-testid="about-edit-btn"
                onClick={() => {
                  setAboutDraft(aboutContent);
                  setAboutEditing(true);
                }}
              >
                Edit
              </Button>
            ) : null}
            {canEdit && aboutEditing ? (
              <Button
                size="sm"
                variant="primary"
                data-testid="about-done-btn"
                onClick={handleAboutDone}
              >
                Done
              </Button>
            ) : null}
          </div>
        </div>

        {aboutEditing && canEdit ? (
          <RichTextEditor
            ariaLabel="Project About"
            testId="about-richtext-editor"
            placeholder="Write the project brief, goals, site context, or key notes…"
            value={aboutDraft}
            onChange={handleAboutChange}
            onBlur={() => flushAboutAutosave(aboutDraft)}
            minHeightPx={150}
          />
        ) : aboutPlainText.length === 0 ? (
          <p
            data-testid="about-empty-placeholder"
            style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}
          >
            {canEdit
              ? 'Add a project brief, scope, or key context so your team has a shared reference.'
              : 'No About summary has been added to this Project yet.'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            <div
              data-testid="about-read-content"
              style={
                aboutCanCollapse && !aboutExpanded
                  ? {
                      maxHeight: '140px',
                      overflow: 'hidden',
                      position: 'relative'
                    }
                  : undefined
              }
            >
              <RichTextView html={aboutContent} />
            </div>
            {aboutCanCollapse ? (
              <div>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="about-toggle-expand-btn"
                  onClick={() => setAboutExpanded((e) => !e)}
                >
                  {aboutExpanded ? 'Show less' : 'Show more'}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </section>
          ) },
          { id: 'notes', label: 'Project Notes', content: (
      <section
        aria-label="Project Notes"
        data-testid="overview-section-notes"
        style={{
          background: 'var(--cw-bg-surface)',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          padding: 'var(--cw-space-5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--cw-space-3)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Project Notes</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
            {canEdit ? (
              <Button
                size="sm"
                variant="secondary"
                data-testid="overview-new-note-btn"
                title={workspaceShortcutLabel('createNote')}
                onClick={() => openNewNoteEditor('overview')}
              >
                + New Note
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              data-testid="overview-notes-view-all-btn"
              onClick={() => setSubView('notes_list')}
            >
              View all
            </Button>
          </div>
        </div>

        {untitledDraft && untitledDraft.projectId === projectId && canEdit ? (
          <div
            data-testid="untitled-draft-banner"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px',
              borderRadius: 'var(--cw-radius-sm)',
              background: 'var(--cw-bg-subtle)',
              border: '1px solid var(--cw-border-subtle)',
              fontSize: '13px'
            }}
          >
            <span>Untitled local draft recovered — add a title to save it.</span>
            <Button size="sm" variant="secondary" title={workspaceShortcutLabel('createNote')}
                onClick={() => openNewNoteEditor('overview')}>
              Resume draft
            </Button>
          </div>
        ) : null}

        {notesPreview.length === 0 && loadState !== 'ready' ? (
          <ListStatus state={loadState} label="Project Notes" onRetry={onReload} />
        ) : notesPreview.length === 0 ? (
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            {canEdit
              ? 'Capture project decisions, site observations, and briefs as lightweight Notes.'
              : 'No Project Notes have been created yet.'}
          </p>
        ) : (
          <ul
            data-testid="overview-notes-preview-list"
            style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}
          >
            {notesPreview.map((note) => (
              <li
                key={note.id}
                data-testid={`overview-note-row-${note.id}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--cw-space-3)',
                  padding: '8px 10px',
                  borderRadius: 'var(--cw-radius-sm)',
                  border: '1px solid var(--cw-border-subtle)'
                }}
              >
                <button
                  type="button"
                  onClick={() => openExistingNote(note, 'overview')}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    font: 'inherit',
                    fontSize: '14px',
                    fontWeight: 500,
                    color: 'var(--cw-text-primary)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    flex: 1
                  }}
                >
                  {note.title}
                </button>
                {/* Overview preview NEVER displays Category; Last edited is subdued & personally hideable */}
                {preferences.showLastEdited ? (
                  <span
                    data-testid={`overview-note-date-${note.id}`}
                    style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', whiteSpace: 'nowrap' }}
                  >
                    {formatSubduedDate(note.updatedAt)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
          ) },
          { id: 'documents', label: 'Project Documents', content: (
      <section
        aria-label="Project Documents"
        data-testid="overview-section-documents"
        style={{
          background: 'var(--cw-bg-surface)',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          padding: 'var(--cw-space-5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--cw-space-3)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Project Documents</h2>
          <Button
            size="sm"
            variant="ghost"
            data-testid="overview-documents-view-all-btn"
            onClick={() => {
              setFocusedDocumentsFolder(null);
              setSubView('documents_browser');
            }}
          >
            View all
          </Button>
        </div>

        {documentsPreview.length === 0 && loadState !== 'ready' ? (
          <ListStatus state={loadState} label="Project Documents" onRetry={onReload} />
        ) : documentsPreview.length === 0 ? (
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            No Project Documents connected yet.
          </p>
        ) : (
          <ul
            data-testid="overview-documents-preview-list"
            style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}
          >
            {documentsPreview.map((entry: OverviewDocumentPreviewItem) => (
              <li
                key={entry.inclusionId}
                data-testid={`overview-doc-row-${entry.inclusionId}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: 'var(--cw-radius-sm)',
                  border: '1px solid var(--cw-border-subtle)'
                }}
              >
                {entry.isDirectory ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedDocumentsFolder(entry.relativePath || entry.displayName);
                      setSubView('documents_browser');
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      font: 'inherit',
                      fontSize: '14px',
                      fontWeight: 500,
                      color: 'var(--cw-text-primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--cw-space-2)',
                      flex: 1,
                      textAlign: 'left'
                    }}
                  >
                    <span aria-hidden="true">📁</span>
                    <span>{entry.displayName}</span>
                    {entry.hasDuplicateName ? (
                      <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        ({entry.connectionDisplayName})
                      </span>
                    ) : null}
                  </button>
                ) : (
                  <button
                    type="button"
                    onDoubleClick={() => void onOpenDocumentFile(entry)}
                    onClick={(e) => {
                      // Single tap on touch devices opens verified original source; desktop uses double-click
                      if ('pointerType' in e.nativeEvent && (e.nativeEvent as PointerEvent).pointerType === 'touch') {
                        void onOpenDocumentFile(entry);
                      }
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      font: 'inherit',
                      fontSize: '14px',
                      color: 'var(--cw-text-primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--cw-space-2)',
                      flex: 1,
                      textAlign: 'left'
                    }}
                  >
                    <span aria-hidden="true">📄</span>
                    <span>{entry.displayName}</span>
                    {entry.hasDuplicateName ? (
                      <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        ({entry.connectionDisplayName})
                      </span>
                    ) : null}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
          ) }
        ]}
      />
    </div>
  );
};
