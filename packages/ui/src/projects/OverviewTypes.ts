import type { ListLoadState } from '../components/Loading';
import {
  NotesCategoryFilter,
  NotesSortOption,
  NotesViewPreferences,
  OverviewDocumentPreviewItem,
  ProjectAccessLevel,
  ProjectLifecycle,
  StorageProviderKind
} from '@cwos/domain';

/** A Note or Document at the head of its list for everyone in the Project. Not the same as a personal Pin. */
export interface ProjectKeptItem { kind: 'note' | 'document'; id: string }

export type SaveSyncStatus =
  | 'idle'
  | 'saving_local'
  | 'saved_local'
  | 'syncing'
  | 'synced'
  | 'retryable_failure'
  | 'conflict'
  | 'held_revoked'
  | 'held_restricted';

export interface OverviewNoteCategoryItem {
  id: string;
  projectId: string;
  name: string;
  noteCount: number;
}

export interface OverviewNoteAttachmentItem {
  id: string;
  noteId: string;
  projectId: string;
  sourceInclusionId: string;
  physicalIdentityId: string;
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
  attachmentMode: 'linked' | 'uploaded';
  operationId: string | null;
  displayName: string;
  relativePath: string;
  availability:
    | 'available'
    | 'temporarily_unavailable'
    | 'reauth_required'
    | 'permission_revoked'
    | 'disconnected';
  collaboratorWarning: string | null;
  createdAt: string;
}

export interface OverviewNoteItem {
  id: string;
  projectId: string;
  title: string;
  content: string;
  categoryId: string | null;
  categoryName: string | null;
  lifecycle: 'active' | 'trashed';
  rowRevision: number;
  updatedAt: string;
  trashedAt?: string | null;
  attachmentCount?: number;
  syncState?: string;
}

export interface OverviewLinkableFileOption {
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
  physicalIdentityId: string;
  displayName: string;
  relativePath: string;
  scopeOwnership?: 'personal' | 'organisation';
}

export interface OverviewStorageDestinationOption {
  connectionId: string;
  displayName: string;
  providerKind: StorageProviderKind;
  state: string;
  scopeOwnership?: 'personal' | 'organisation';
}

export interface OverviewAttachmentDefaultDestination {
  connectionId: string;
  destinationRelativePath: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
}

export interface OverviewConflictItem {
  conflictId: string;
  recordKind: string;
  recordId: string;
  authoritativeRevision: number;
  authoritativeContent: Record<string, unknown>;
  localContent: Record<string, unknown>;
}

export interface OverviewUntitledDraft {
  draftId: string;
  projectId: string;
  content: string;
  categoryId: string | null;
  updatedAt: string;
}

export interface ProjectOverviewViewProps {
  /** The three tabs that replaced Overview (UX-116). */
  page: 'about' | 'notes' | 'documents';
  /** The open Note, from the address. A new Note has an identifier before it is saved. */
  openNoteId: string | null;
  onOpenNote: (noteId: string | null) => void;
  /** Opens the Notes or Documents tab, and the kept Note when one is named. */
  onOpenPage: (page: 'notes' | 'documents', noteId?: string) => void;
  /** Starts a new Note on the Notes page. */
  onNewNote?: () => void;
  kept: ProjectKeptItem[];
  onToggleKept: (item: ProjectKeptItem, keep: boolean) => void;
  /** Facts the Project already holds, shown in About. */
  facts: Array<{ label: string; value: string }>;
  loadState?: ListLoadState;
  onReload?: () => void;
  projectId: string;
  projectName: string;
  projectLifecycle: ProjectLifecycle;
  effectiveAccess: ProjectAccessLevel;
  orgRestricted: boolean;

  // About
  aboutContent: string;
  aboutRevision: number;
  aboutSaveStatus: SaveSyncStatus;
  aboutStatusMessage?: string | null;
  onAutosaveAbout: (nextHtml: string, baseRevision: number) => Promise<void> | void;

  // Notes & Categories
  notes: OverviewNoteItem[];
  trashedNotes: OverviewNoteItem[];
  categories: OverviewNoteCategoryItem[];
  preferences: NotesViewPreferences;
  noteSaveStatus: SaveSyncStatus;
  noteStatusMessage?: string | null;
  untitledDraft: OverviewUntitledDraft | null;
  onSaveUntitledDraft: (draft: OverviewUntitledDraft | null) => void;
  onCreateNote: (input: {
    id: string;
    title: string;
    content: string;
    categoryId: string | null;
  }) => Promise<OverviewNoteItem | null>;
  onUpdateNote: (input: {
    noteId: string;
    title: string;
    content: string;
    categoryId: string | null;
    expectedRevision: number;
  }) => Promise<OverviewNoteItem | null>;
  onTrashNote: (noteId: string) => Promise<void>;
  onRestoreNote: (noteId: string) => Promise<void>;
  onLoadTrashedNotes: () => Promise<void>;

  // Categories
  onCreateCategory: (name: string) => Promise<OverviewNoteCategoryItem | null>;
  onRenameCategory: (categoryId: string, name: string) => Promise<void>;
  onDeleteCategory: (categoryId: string) => Promise<void>;

  // Personal Preferences
  onUpdatePreferences: (patch: Partial<NotesViewPreferences>) => Promise<void> | void;
  /** This person's own Notes order for the Project, used by the My order sort. */
  onLoadNotesOrder?: () => Promise<string[]>;
  onSaveNotesOrder?: (noteIds: string[]) => Promise<void>;

  // Attachments
  attachmentsByNoteId: Record<string, OverviewNoteAttachmentItem[]>;
  onLoadNoteAttachments: (noteId: string) => Promise<void>;
  linkableFiles: OverviewLinkableFileOption[];
  storageDestinations: OverviewStorageDestinationOption[];
  attachmentDefault: OverviewAttachmentDefaultDestination | null;
  onLinkExistingAttachment: (
    noteId: string,
    file: OverviewLinkableFileOption
  ) => Promise<OverviewNoteAttachmentItem | null>;
  onUploadNewAttachment: (
    noteId: string,
    input: {
      files: Array<{ name: string }>;
      connectionId: string;
      destinationRelativePath: string;
      rememberAsProjectDefault: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onRemoveAttachment: (noteId: string, attachmentId: string) => Promise<void>;
  onOpenAttachment: (attachment: OverviewNoteAttachmentItem) => Promise<void> | void;

  // Documents Preview & Full Browser (Phase 09 inside Overview)
  allDocumentsEntries: OverviewDocumentPreviewItem[];
  onOpenDocumentFile: (entry: OverviewDocumentPreviewItem) => Promise<void> | void;
  renderDocumentsBrowser?: (ctx: {
    focusedFolderPath: string | null;
    onClearFocusedFolder: () => void;
  }) => React.ReactNode;

  // Conflicts (About & Notes)
  conflicts: OverviewConflictItem[];
  onResolveConflict: (
    conflictId: string,
    resolution: 'keep_authoritative' | 'apply_local'
  ) => Promise<void>;

  // Navigation / initial state
  initialCategoryFilter?: NotesCategoryFilter;
  initialSortBy?: NotesSortOption;
}
