import { CustomPanels, MoveHandle } from '../components/CustomPanels';
import { useItemDrag } from '../components/useItemDrag';
import { anchorPanelEnd, anchorPanelStart } from '../components/anchorPanel';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NotesCategoryFilter,
  NotesSortOption,
  evaluateNoteDraftState,
  filterProjectNotes,
  sanitizeRichTextHtml,
  shouldCollapseAboutContent,
  moveNoteInOrder,
  sortProjectNotes,
  stripRichTextToPlainText
} from '@cwos/domain';
import { useMenuDismissal } from '../components/useTemporaryOverlay';
import { ArrowLeft, ChevronDown, FileIcon, FileTextOutlinedIcon, FolderIcon } from '../components/Icons';
import { formatDate as formatSubduedDate } from '../components/dateTime';
import { EmptyState } from '../components/DesignSystemPrimitives';
import { ContextualState } from '../components/StructureAndForms';
import { showToast } from '../components/Toast';
import { usePinItem } from '../components/PinRecords';
import { useRowKeys } from '../components/useRowKeys';
import { Button } from '../components/Button';
import { ListStatus } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog, PopoverMenu } from '../components/Overlays';
import {
  OverviewNoteAttachmentItem,
  OverviewNoteCategoryItem,
  OverviewNoteItem,
  ProjectKeptItem,
  ProjectOverviewViewProps,
  SaveSyncStatus
} from './OverviewTypes';
import { RichTextEditor, RichTextView } from './RichTextEditor';
import { Input, Select, Checkbox, Button as AntButton } from 'antd';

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
      return { text: 'Saved on this device. It is sent again soon', tone: 'warning' };
    case 'conflict':
      return { text: 'Someone else changed this', tone: 'danger' };
    case 'held_revoked':
      return { text: 'Your access changed. Your text is kept', tone: 'danger' };
    case 'held_restricted':
      return { text: 'Read-only. Your text is kept', tone: 'warning' };
    default:
      return null;
  }
}

/**
 * Phase 08 — Project Overview Knowledge Base, About & Full Project Notes Experience.
 * Authority: Product §§8.1, 9, 13, 22.2–24; UX §§14.1, 20C, 21.3, 29, 31–32.
 */
export const ProjectOverviewView: React.FC<ProjectOverviewViewProps> = ({
  page,
  openNoteId,
  onOpenNote,
  onOpenPage,
  onNewNote,
  kept,
  onToggleKept,
  facts,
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

  const pinItem = usePinItem();
  // Navigation & preserved origin state
  const subView = page === 'about' ? 'about' : page === 'documents' ? 'documents_browser' : openNoteId ? 'note_editor' : 'notes_list';
  const [categoryFilter, setCategoryFilter] = useState<NotesCategoryFilter>(initialCategoryFilter);
  const [showingRecentlyDeleted, setShowingRecentlyDeleted] = useState(false);
  const [focusedDocumentsFolder, setFocusedDocumentsFolder] = useState<string | null>(null);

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
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const categoryMenuRef = useMenuDismissal(categoryMenuOpen, () => setCategoryMenuOpen(false));
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewMenuRef = useMenuDismissal(viewMenuOpen, () => setViewMenuOpen(false));
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategoryInList, setAddingCategoryInList] = useState(false);
  const [addingCategoryInEditor, setAddingCategoryInEditor] = useState(false);
  const [renamingCategory, setRenamingCategory] = useState<{ id: string; name: string } | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<OverviewNoteCategoryItem | null>(null);

  // Attachment UI state
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const attachmentMenuRef = useMenuDismissal(attachmentMenuOpen, () => setAttachmentMenuOpen(false));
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
    const sorted = sortProjectNotes(filtered, preferences.sortBy, savedOrder);
    const top = new Set(kept.filter((k) => k.kind === 'note').map((k) => k.id));
    return [...sorted.filter((n) => top.has(n.id)), ...sorted.filter((n) => !top.has(n.id))];
  }, [notes, categoryFilter, preferences.sortBy, savedOrder, kept]);
  const isKept = (kind: ProjectKeptItem['kind'], id: string) => kept.some((k) => k.kind === kind && k.id === id);
  const canReorderNotes = manual && Boolean(onSaveNotesOrder) && notesOrder?.projectId === projectId && filteredAndSortedNotes.length > 1;
  const noteDrag = useItemDrag<string>();
  const noteKeys = useRowKeys<HTMLTableSectionElement>();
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
  const openNewNoteEditor = () => {

    // Preselect Category when opened from a specific Category-filtered list (Product §9)
    const preselectedCategoryId =
      categoryFilter !== 'all' && categoryFilter !== 'uncategorised'
        ? categoryFilter
        : null;

    const newId = untitledDraft?.projectId === projectId ? untitledDraft.draftId : crypto.randomUUID();
    setActiveNoteId(newId);
    // Recover existing untitled draft for this project if present
    if (untitledDraft && untitledDraft.projectId === projectId) {
      setIsExistingNote(false);
      setEditorTitle('');
      setLastValidTitle('');
      setEditorContent(untitledDraft.content);
      setEditorCategoryId(untitledDraft.categoryId ?? preselectedCategoryId);
      setEditorRevision(0);
    } else {
      setIsExistingNote(false);
      setEditorTitle('');
      setLastValidTitle('');
      setEditorContent('');
      setEditorCategoryId(preselectedCategoryId);
      setEditorRevision(0);
    }
    setEditorValidationError(null);
    setUploadStatusMsg(null);
    onOpenNote(newId);
  };

  const showNote = (note: OverviewNoteItem) => {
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
    void onLoadNoteAttachments(note.id);
  };
  // The address decides which Note is open, so a link, Back and a reload all lead to the same place.
  const arriving = openNoteId && openNoteId !== activeNoteId ? notes.find((n) => n.id === openNoteId) ?? null : null;
  useEffect(() => {
    if (!openNoteId) setActiveNoteId(null);
    else if (arriving) showNote(arriving);
    else if (openNoteId !== activeNoteId && untitledDraft?.draftId === openNoteId) openNewNoteEditor();
    // Only the address and the arrival of its Note matter here. Text being written must not be replaced.
  }, [openNoteId, arriving?.id]);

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

    onOpenNote(null);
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
      return;
    }
    await deleteNote(activeNoteId, editorTitle);
    onOpenNote(null);
  };
  /** Trash keeps a Note for 30 days, so deleting offers Undo instead of a question. */
  const deleteNote = async (noteId: string, title: string) => {
    if (noteAutosaveTimerRef.current) clearTimeout(noteAutosaveTimerRef.current);
    try {
      await onTrashNote(noteId);
      showToast(`“${title || 'Note'}” moved to Trash`, () => onRestoreNote(noteId).catch(() => showToast('The Note could not be restored. It is in Trash.')));
    } catch { showToast('The Note could not be deleted. Try again.'); }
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
          res.error ?? 'It could not be uploaded there. Your Note is kept. Choose another place.'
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
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>Two people changed the same text</h3>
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
                {c.recordKind === 'project_about' ? 'About' : 'A Note'}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                <strong>Saved by someone else:</strong> {authTitle ? `${authTitle}: ` : ''}
                {authBody || '(empty)'}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                <strong>Your text:</strong> {localTitle ? `${localTitle}: ` : ''}
                {localBody || '(empty)'}
              </div>
              <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                <Button
                  variant="secondary"
                  onClick={() => void onResolveConflict(c.conflictId, 'keep_authoritative')}
                >
                  Keep what is saved
                </Button>
                <Button
                  variant="primary"
                  onClick={() => void onResolveConflict(c.conflictId, 'apply_local')}
                >
                  Use my text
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
    canEdit && subView === 'notes_list' && !showingRecentlyDeleted,
    openNewNoteEditor
  );

  if (subView === 'note_editor' && activeNoteId !== openNoteId) {
    return loadState === 'ready' && !arriving ? (
      <ContextualState kind="unavailable" headingLevel={2} title="This Note is not available" message="It may be in Trash, or you no longer have access." action={<Button onClick={() => onOpenNote(null)}>All Notes</Button>} />
    ) : <ListStatus state={loadState === 'ready' ? 'loading' : loadState} label="Notes" onRetry={onReload} />;
  }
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
            data-testid="back-to-notes-btn"
            onClick={leaveNoteEditor}
          >
            <ArrowLeft size={14} /> Notes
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
                  ...pinItem({ kind: 'project_note', id: activeNoteId!, projectId, label: editorTitle }),
                  { id: 'keep', label: isKept('note', activeNoteId!) ? 'Remove from top' : 'Keep at top', onSelect: () => onToggleKept({ kind: 'note', id: activeNoteId! }, !isKept('note', activeNoteId!)) },
                  { id: 'delete-note', label: 'Delete Note', onSelect: () => void handleConfirmDeleteNote() }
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
            <Input
              ref={(field) => { titleInputRef.current = field?.input ?? null; }}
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
            <Select
              id="cw-note-category-select"
              data-testid="note-category-select"
              disabled={!canEdit}
              value={editorCategoryId ?? ''}
              onChange={(value: string) => {
                const val = value;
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
              style={{ minWidth: 120 }}
            >
              <Select.Option value="">None</Select.Option>
              {categories.map((cat) => (
                <Select.Option key={cat.id} value={cat.id}>
                  {cat.name}
                </Select.Option>
              ))}
              {canEdit ? <Select.Option value="__new__">+ New Category</Select.Option> : null}
            </Select>

            {addingCategoryInEditor && canEdit ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Input
                  type="text"
                  aria-label="New Category name"
                  placeholder="Category name"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateCategoryInline('editor');
                    if (e.key === 'Escape') setAddingCategoryInEditor(false);
                  }}
                  style={{ fontSize: '13px' }}
                />
                <Button variant="primary" onClick={() => void handleCreateCategoryInline('editor')}>
                  Add
                </Button>
                <Button variant="ghost" onClick={() => setAddingCategoryInEditor(false)}>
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
                <div ref={attachmentMenuRef} style={{ position: 'relative' }}>
                  <Button
                    variant="secondary"
                    data-testid="add-attachment-btn"
                    onClick={() => setAttachmentMenuOpen((o) => !o)}
                  >
                    + Add Attachment <ChevronDown size={11} />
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
                        variant="ghost"
                        data-testid="link-existing-file-option"
                        onClick={() => handleAttachmentActionGuard('link')}
                      >
                        Link Existing File
                      </Button>
                      <Button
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
                        <Button variant="ghost" onClick={() => void onOpenAttachment(att)}>
                          Open
                        </Button>
                      )}
                      {canEdit && activeNoteId ? (
                        <Button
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
                  <Button variant="ghost" onClick={() => setLinkPickerOpen(false)}>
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
                  <Button variant="ghost" onClick={() => setUploadDialogOpen(false)}>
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
                  <Select
                    aria-label="Destination storage connection"
                    value={uploadSelectedConnId}
                    onChange={(value: string) => setUploadSelectedConnId(value)}
                    style={{ minWidth: 120 }}
                  >
                    <Select.Option value="">Choose storage destination…</Select.Option>
                    {storageDestinations.map((dest) => (
                      <Select.Option key={dest.connectionId} value={dest.connectionId}>
                        {dest.displayName} ({dest.providerKind})
                      </Select.Option>
                    ))}
                  </Select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                  Destination folder path (optional)
                  <Input
                    type="text"
                    placeholder="e.g. Notes/Site Photos"
                    value={uploadDestPath}
                    onChange={(e) => setUploadDestPath(e.target.value)}
                    
                  />
                </label>

                {destCollaboratorWarning ? (
                  <div style={{ fontSize: '12px', color: 'var(--cw-status-warning)' }}>
                    {destCollaboratorWarning}
                  </div>
                ) : null}

                <Checkbox checked={uploadRememberDefault} onChange={(e) => setUploadRememberDefault(e.target.checked)} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>Remember as optional default destination for Project Notes</Checkbox>

                <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
                  <Button
                    variant="primary"
                    disabled={uploadBusy || uploadFileNames.length === 0 || !uploadSelectedConnId}
                    onClick={() => void handleCommitUpload()}
                  >
                    {uploadBusy ? 'Uploading…' : 'Upload & Attach'}
                  </Button>
                  <Button variant="ghost" onClick={() => setUploadDialogOpen(false)}>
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
              variant="secondary"
              data-testid="untitled-prompt-discard-btn"
              onClick={() => {
                setUntitledLeavePromptOpen(false);
                onSaveUntitledDraft(null);
                onOpenNote(null);
              }}
            >
              Discard draft
            </Button>
          </div>
        </Dialog>

        {/* Delete Note confirmation */}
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
        {renderConflictsPanel()}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 'var(--cw-space-2)'
          }}
        >
          <h2 className="cw-page-title">{showingRecentlyDeleted ? 'Trash' : 'Notes'}</h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
            {!showingRecentlyDeleted && canEdit ? (
              <Button
                variant="primary"
                data-testid="notes-list-new-note-btn"
                title={workspaceShortcutLabel('createNote')}
                onClick={openNewNoteEditor}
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
            <div ref={categoryMenuRef} style={{ position: 'relative' }}>
              <Button
                variant="secondary"
                data-testid="notes-categories-menu-btn"
                onClick={() => {
                  setCategoryMenuOpen((o) => !o);
                  setViewMenuOpen(false);
                }}
              >
                Category: {activeCategoryLabel} <ChevronDown size={11} />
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
                    variant={categoryFilter === 'all' ? 'secondary' : 'ghost'}
                    onClick={() => {
                      setCategoryFilter('all');
                      setCategoryMenuOpen(false);
                    }}
                  >
                    All Notes
                  </Button>
                  <Button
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
                          <Input
                            type="text"
                            aria-label="Rename Category"
                            value={renamingCategory.name}
                            onChange={(e) =>
                              setRenamingCategory({ id: cat.id, name: e.target.value })
                            }
                            style={{ flex: 1, fontSize: '12px' }}
                          />
                          <Button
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
                                variant="ghost"
                                aria-label={`Rename ${cat.name}`}
                                onClick={() => setRenamingCategory({ id: cat.id, name: cat.name })}
                              >
                                Rename
                              </Button>
                              <Button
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
                          <Input
                            type="text"
                            aria-label="New Category name"
                            placeholder="Category name"
                            value={newCategoryName}
                            onChange={(e) => setNewCategoryName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleCreateCategoryInline('list');
                              if (e.key === 'Escape') setAddingCategoryInList(false);
                            }}
                            style={{ flex: 1, fontSize: '12px' }}
                          />
                          <Button
                            variant="primary"
                            onClick={() => void handleCreateCategoryInline('list')}
                          >
                            Add
                          </Button>
                        </div>
                      ) : (
                        <Button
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
              <div ref={viewMenuRef} style={{ position: 'relative' }}>
                <Button
                  variant="secondary"
                  data-testid="notes-view-menu-btn"
                  onClick={() => {
                    setViewMenuOpen((o) => !o);
                    setCategoryMenuOpen(false);
                  }}
                >
                  View <ChevronDown size={11} />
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
                        { id: 'last_edited_desc', label: 'Last edited first' },
                        { id: 'name_asc', label: 'Name A to Z' },
                        { id: 'category_asc', label: 'Category A to Z' },
                        ...(onSaveNotesOrder ? [{ id: 'manual' as const, label: 'My order' }] : [])
                      ] as Array<{ id: NotesSortOption; label: string }>
                    ).map((opt) => (
                      <Button
                        key={opt.id}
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
                    <Checkbox checked={preferences.showCategory} onChange={(e) => void onUpdatePreferences({ showCategory: e.target.checked })} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>Category</Checkbox>
                    <Checkbox checked={preferences.showLastEdited} onChange={(e) => void onUpdatePreferences({ showLastEdited: e.target.checked })} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>Last edited</Checkbox>
                  </div>
                ) : null}
              </div>

              <PopoverMenu
                triggerLabel="⋯"
                ariaLabel="Notes list actions"
                items={[
                  {
                    id: 'trash',
                    label: 'Trash',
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
              variant="secondary"
              onClick={() => setShowingRecentlyDeleted(false)}
            >
              <ArrowLeft size={14} /> Notes
            </Button>
          </div>
        )}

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
            <span>An untitled Note was kept. Add a title to save it.</span>
            <Button variant="secondary" title={workspaceShortcutLabel('createNote')}
                onClick={openNewNoteEditor}>
              Resume draft
            </Button>
          </div>
        ) : null}

        {/* Trash */}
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
              <EmptyState title="Trash is empty" description="Deleted Notes stay here for 30 days. You can restore them until then." />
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
              loadState !== 'ready' ? <ListStatus state={loadState} label="Notes" onRetry={onReload} />
                : <EmptyState title={categoryFilter === 'all' ? 'No Notes yet' : 'No Notes in this Category'} description="Write down decisions, site observations and briefs. Everyone in the Project can read them."
                    action={canEdit ? <Button variant="primary" onClick={openNewNoteEditor}>New Note</Button> : undefined} />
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
                    <th style={{ width: 48 }}><span className="cw-sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody {...noteKeys}>
                  {filteredAndSortedNotes.map((note, index) => (
                    <tr
                      key={note.id}
                      data-testid={`notes-list-row-${note.id}`}
                      data-row={note.id}
                      aria-label={note.title}
                      onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') onOpenNote(note.id); }}
                      style={{ borderBottom: '1px solid var(--cw-border-subtle)', cursor: 'pointer' }}
                      onClick={(e) => {
                        if (!(e.target as HTMLElement).closest('button')) onOpenNote(note.id);
                      }}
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
                        <AntButton style={{ justifyContent: 'flex-start', textAlign: 'start' }} type="text" onClick={() => onOpenNote(note.id)}>
                          {note.title}
                        </AntButton>
                        {isKept('note', note.id) ? <StatusPill tone="neutral">Kept at top</StatusPill> : null}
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
                      <td>{canEdit || pinItem({ kind: 'project_note', id: note.id, projectId, label: note.title }).length ? (
                        <PopoverMenu triggerLabel="⋯" inRow ariaLabel={`Actions for ${note.title}`} items={[
                          ...pinItem({ kind: 'project_note', id: note.id, projectId, label: note.title }),
                          ...(!canEdit ? [] : [{ id: 'keep', label: isKept('note', note.id) ? 'Remove from top' : 'Keep at top', onSelect: () => onToggleKept({ kind: 'note', id: note.id }, !isKept('note', note.id)) },
                          { id: 'delete', label: 'Delete Note', onSelect: () => void deleteNote(note.id, note.title) }])
                        ]} />
                      ) : null}</td>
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
              ? `${deletingCategory.noteCount} ${deletingCategory.noteCount === 1 ? 'Note' : 'Notes'} will have no Category. The Notes and their files stay.`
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
            onClearFocusedFolder: () => setFocusedDocumentsFolder(null)
          })}
        </>
      );
    }

    return null;
  }

  const notesHere = sortProjectNotes(filterProjectNotes(notes, 'all', 'active'), preferences.sortBy === 'manual' ? 'last_edited_desc' : preferences.sortBy, []);
  const documentsHere = [...allDocumentsEntries].sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.displayName.localeCompare(b.displayName, undefined, { numeric: true })).slice(0, 5);

  // Overview: the description, the newest Notes, the first Documents, the facts the Project holds, and what it keeps at the top
  const keptLinks: Array<{ kind: ProjectKeptItem['kind']; folder: boolean; id: string; label: string; open: () => void }> = kept.flatMap<{ kind: ProjectKeptItem['kind']; folder: boolean; id: string; label: string; open: () => void }>((item) => {
    if (item.kind === 'note') {
      const note = notes.find((n) => n.id === item.id);
      return note ? [{ kind: item.kind, folder: false, id: note.id, label: note.title, open: () => onOpenPage('notes', note.id) }] : [];
    }
    const doc = allDocumentsEntries.find((d) => d.inclusionId === item.id);
    return doc ? [{ kind: item.kind, folder: doc.isDirectory, id: item.id, label: doc.displayName, open: () => (doc.isDirectory ? onOpenPage('documents') : void onOpenDocumentFile(doc)) }] : [];
  });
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
          { id: 'notes', label: 'Notes', content: (
      <section aria-label="Notes" data-testid="overview-section-notes" className="cw-dash-section">
        <div className="cw-overview-head"><h2>Notes{notesHere.length ? <span className="cw-quiet"> {notesHere.length}</span> : null}</h2>
          {canEdit && onNewNote ? <Button data-testid="overview-new-note-btn" title={workspaceShortcutLabel('createNote')} onClick={onNewNote}>+ New Note</Button> : null}
          <Button variant="ghost" data-testid="overview-notes-view-all-btn" onClick={() => onOpenPage('notes')}>All Notes</Button></div>
        {!notesHere.length && loadState !== 'ready' ? <ListStatus state={loadState} label="Notes" onRetry={onReload} />
          : !notesHere.length ? <p className="cw-note">{canEdit ? 'Write down decisions, site observations and briefs.' : 'No Notes yet.'}</p> : (
            <ul className="cw-overview-list" data-testid="overview-notes-preview-list">
              {notesHere.slice(0, 5).map((note) => <li key={note.id}><button type="button" title={note.title} onClick={() => onOpenPage('notes', note.id)}><FileTextOutlinedIcon size={14} /><span>{note.title}</span><span className="cw-quiet">{formatSubduedDate(note.updatedAt)}</span></button></li>)}
            </ul>
          )}
      </section>
          ) },
          { id: 'documents', label: 'Documents', content: (
      <section aria-label="Documents" data-testid="overview-section-documents" className="cw-dash-section">
        <div className="cw-overview-head"><h2>Documents{allDocumentsEntries.length ? <span className="cw-quiet"> {allDocumentsEntries.filter((d) => !d.isDirectory).length}</span> : null}</h2>
          <Button variant="ghost" data-testid="overview-documents-view-all-btn" onClick={() => onOpenPage('documents')}>All Documents</Button></div>
        {!allDocumentsEntries.length && loadState !== 'ready' ? <ListStatus state={loadState} label="Documents" onRetry={onReload} />
          : !allDocumentsEntries.length ? <p className="cw-note">{canEdit ? 'Add contracts, drawings and other formal files under All Documents.' : 'No Documents yet.'}</p> : (
            <ul className="cw-overview-list" data-testid="overview-documents-preview-list">
              {documentsHere.map((doc) => <li key={doc.inclusionId}><button type="button" title={doc.displayName} onClick={() => (doc.isDirectory ? onOpenPage('documents') : void onOpenDocumentFile(doc))}>{doc.isDirectory ? <FolderIcon size={14} /> : <FileIcon size={14} />}<span>{doc.displayName}</span></button></li>)}
            </ul>
          )}
      </section>
          ) },
          { id: 'facts', label: 'Key facts', content: (
      <section aria-label="Key facts" data-testid="about-facts" className="cw-dash-section">
        <h2 style={{ margin: '0 0 10px', fontSize: '16px', fontWeight: 600 }}>Key facts</h2>
        <dl className="cw-facts">{facts.map((fact) => <React.Fragment key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></React.Fragment>)}</dl>
      </section>
          ) },
          { id: 'kept', label: 'Kept at top', content: (
      <section aria-label="Kept at top" data-testid="about-kept" className="cw-dash-section">
        <h2 style={{ margin: '0 0 10px', fontSize: '16px', fontWeight: 600 }}>Kept at top</h2>
        {keptLinks.length === 0 ? (
          <EmptyState title="Nothing kept yet" description="Choose Keep at top on the brief, the requirements or a tender paper. It then heads its list and shows here."
            action={canEdit ? <Button onClick={() => onOpenPage('notes')}>Open Notes</Button> : undefined} />
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {keptLinks.map((link) => (
              <li key={link.id}><Button variant="ghost" onClick={link.open}>{link.kind === 'note' ? <FileTextOutlinedIcon size={14} /> : link.folder ? <FolderIcon size={14} /> : <FileIcon size={14} />} {link.label}</Button></li>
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
