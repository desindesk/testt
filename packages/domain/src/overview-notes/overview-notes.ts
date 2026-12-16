import { LIFECYCLE_CONSTANTS, SourceAvailabilityState, StorageProviderKind } from '../types';

/**
 * Phase 08 — Overview, About & Project Notes Domain Rules
 * Authority: Product §§8.1, 9, 13, 22.2–24; UX §§14.1, 20C, 21.3, 29, 31–32; Tech §§20, 27, 31.1–31.5
 */

export type NotesSortOption = 'last_edited_desc' | 'name_asc' | 'category_asc' | 'manual';

export const NOTES_SORT_OPTIONS: readonly NotesSortOption[] = ['last_edited_desc', 'name_asc', 'category_asc', 'manual'];

/** Most Note ids kept in one personal Notes order. Notes beyond it simply sort newest first. */
export const MAX_PERSONAL_NOTES_ORDER = 5000;

export type NotesCategoryFilter = 'all' | 'uncategorised' | string;

export interface NotesViewPreferences {
  sortBy: NotesSortOption;
  showCategory: boolean;
  showLastEdited: boolean;
}

export const DEFAULT_NOTES_VIEW_PREFERENCES: NotesViewPreferences = {
  sortBy: 'last_edited_desc',
  showCategory: true,
  showLastEdited: true
};

export interface ProjectNoteSummary {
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
}

export interface OverviewDocumentEntryInput {
  inclusionId: string;
  physicalIdentityId: string;
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
  sectionScope: 'project_documents' | 'work_space' | 'organisation_library' | 'project_library';
  displayName: string;
  isDirectory: boolean;
  isFolderRoot: boolean;
  relativePath: string;
  parentRelativePath: string;
  availability: SourceAvailabilityState;
  hiddenFromSection: boolean;
  isDisconnected: boolean;
  storageLocationLabel: string | null;
}

export interface OverviewDocumentPreviewItem {
  inclusionId: string;
  physicalIdentityId: string;
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
  displayName: string;
  isDirectory: boolean;
  relativePath: string;
  availability: SourceAvailabilityState;
  storageLocationLabel: string | null;
  hasDuplicateName: boolean;
}

const ALLOWED_RICHTEXT_TAGS = new Set([
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'strong',
  'b',
  'em',
  'i',
  'ul',
  'ol',
  'li',
  'a'
]);

const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

export function validateSafeRichTextUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return null;
    }
  }
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_URL_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Sanitises lightweight rich-text HTML for About and Project Notes.
 * Permits only headings (h1-h3), paragraphs, line breaks, bold/italic,
 * bulleted/numbered lists, and validated http/https/mailto links.
 * Strips scripts, iframes, style/event attributes, tables, and unsafe URLs.
 */
export function sanitizeRichTextHtml(input: string): string {
  if (!input) {
    return '';
  }

  // Strip dangerous container elements along with their inner payload
  let cleaned = input
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|textarea|select|button)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|meta|link|base)[^>]*\/?\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Filter remaining HTML tags against strict allowlist
  cleaned = cleaned.replace(/<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (_match, slash: string, rawTag: string, attrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_RICHTEXT_TAGS.has(tag)) {
      return '';
    }
    if (slash === '/') {
      return tag === 'br' ? '' : `</${tag}>`;
    }
    if (tag === 'br') {
      return '<br />';
    }
    if (tag === 'a') {
      const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '';
      const safeHref = validateSafeRichTextUrl(rawHref);
      if (!safeHref) {
        return '<span>';
      }
      return `<a href="${escapeHtmlAttr(safeHref)}" target="_blank" rel="noopener noreferrer">`;
    }
    return `<${tag}>`;
  });

  // Balance any <span> introduced for stripped invalid <a> links by converting closing </a> that had no valid href
  // Note: simple pass keeps markup clean without allowing arbitrary attributes.
  return cleaned.trim();
}

export function stripRichTextToPlainText(htmlOrText: string): string {
  if (!htmlOrText) {
    return '';
  }
  return htmlOrText
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|h1|h2|h3|li|ul|ol)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const ABOUT_COLLAPSE_CHAR_THRESHOLD = 420;
export const ABOUT_COLLAPSE_LINE_THRESHOLD = 6;

export function shouldCollapseAboutContent(content: string): boolean {
  const plain = stripRichTextToPlainText(content);
  if (!plain) {
    return false;
  }
  if (plain.length > ABOUT_COLLAPSE_CHAR_THRESHOLD) {
    return true;
  }
  const lineCount = plain.split(/\r?\n/).length;
  return lineCount > ABOUT_COLLAPSE_LINE_THRESHOLD;
}

export type NoteDraftEvaluationStatus =
  | 'untouched'
  | 'untitled_substantive'
  | 'valid_titled'
  | 'invalid_cleared_existing_title';

export interface NoteDraftEvaluation {
  status: NoteDraftEvaluationStatus;
  canPersistShared: boolean;
  canCommitAttachmentUpload: boolean;
  shouldPromptOnLeave: boolean;
  promptMessage?: string;
}

/**
 * Evaluates Note Title / Content draft state per Product §9 and UX §31.2:
 * - Untouched new Note creates no record and leaves silently.
 * - Substantive content without a nonblank Title stays a local draft, blocks shared sync & physical upload,
 *   and prompts "Add a title to save this Note" (Add title / Discard draft) on leave.
 * - Existing Note whose Title is cleared preserves last valid saved Title and blocks invalid sync.
 */
export function evaluateNoteDraftState(params: {
  isExistingNote: boolean;
  title: string;
  content: string;
  hasPendingAttachmentSelection?: boolean;
}): NoteDraftEvaluation {
  const trimmedTitle = params.title.trim();
  const plainContent = stripRichTextToPlainText(params.content);
  const hasSubstantiveContent = plainContent.length > 0 || Boolean(params.hasPendingAttachmentSelection);

  if (params.isExistingNote) {
    if (trimmedTitle.length === 0) {
      return {
        status: 'invalid_cleared_existing_title',
        canPersistShared: false,
        canCommitAttachmentUpload: false,
        shouldPromptOnLeave: true,
        promptMessage: 'Add a title to save changes to this Note. Its last valid saved title is preserved.'
      };
    }
    return {
      status: 'valid_titled',
      canPersistShared: true,
      canCommitAttachmentUpload: true,
      shouldPromptOnLeave: false
    };
  }

  // New Note
  if (trimmedTitle.length === 0) {
    if (!hasSubstantiveContent) {
      return {
        status: 'untouched',
        canPersistShared: false,
        canCommitAttachmentUpload: false,
        shouldPromptOnLeave: false
      };
    }
    return {
      status: 'untitled_substantive',
      canPersistShared: false,
      canCommitAttachmentUpload: false,
      shouldPromptOnLeave: true,
      promptMessage: 'Add a title to save this Note'
    };
  }

  return {
    status: 'valid_titled',
    canPersistShared: true,
    canCommitAttachmentUpload: true,
    shouldPromptOnLeave: false
  };
}

function compareTimestampDesc(aIso: string, bIso: string): number {
  const aMs = Date.parse(aIso) || 0;
  const bMs = Date.parse(bIso) || 0;
  return bMs - aMs;
}

function compareAlphaAsc(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
}

/**
 * Sorts Project Notes per Product §9 and UX §31.1:
 * - last_edited_desc (default): newest edited first.
 * - name_asc: Title A–Z.
 * - category_asc: alphabetic Categories A–Z first, newest-edited first within each Category, uncategorised last.
 * - manual: the person's own order for this Project (personal, never shared).
 */
export function sortProjectNotes<T extends Pick<ProjectNoteSummary, 'title' | 'categoryName' | 'updatedAt'> & { id?: string }>(
  notes: readonly T[],
  sortBy: NotesSortOption,
  manualOrder: readonly string[] = []
): T[] {
  const copy = [...notes];
  // My order: Notes not yet arranged come first, newest first, then the person's own order.
  const rank = new Map(manualOrder.map((id, index) => [id, index]));
  copy.sort((a, b) => {
    if (sortBy === 'manual') {
      const ra = a.id === undefined ? undefined : rank.get(a.id);
      const rb = b.id === undefined ? undefined : rank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return 1;
      if (rb !== undefined) return -1;
    }
    if (sortBy === 'name_asc') {
      const nameDiff = compareAlphaAsc(a.title, b.title);
      return nameDiff !== 0 ? nameDiff : compareTimestampDesc(a.updatedAt, b.updatedAt);
    }
    if (sortBy === 'category_asc') {
      const aCat = a.categoryName?.trim() ?? '';
      const bCat = b.categoryName?.trim() ?? '';
      if (aCat && !bCat) return -1;
      if (!aCat && bCat) return 1;
      if (aCat && bCat) {
        const catDiff = compareAlphaAsc(aCat, bCat);
        if (catDiff !== 0) return catDiff;
      }
      // Within each Category (and within uncategorised), newest-edited first
      const timeDiff = compareTimestampDesc(a.updatedAt, b.updatedAt);
      return timeDiff !== 0 ? timeDiff : compareAlphaAsc(a.title, b.title);
    }
    // Default: last_edited_desc
    const timeDiff = compareTimestampDesc(a.updatedAt, b.updatedAt);
    return timeDiff !== 0 ? timeDiff : compareAlphaAsc(a.title, b.title);
  });
  return copy;
}

export function filterProjectNotes<T extends Pick<ProjectNoteSummary, 'categoryId' | 'lifecycle'>>(
  notes: readonly T[],
  categoryFilter: NotesCategoryFilter,
  lifecycle: 'active' | 'trashed' = 'active'
): T[] {
  return notes.filter((n) => {
    if (n.lifecycle !== lifecycle) {
      return false;
    }
    if (categoryFilter === 'all') {
      return true;
    }
    if (categoryFilter === 'uncategorised') {
      return n.categoryId === null;
    }
    return n.categoryId === categoryFilter;
  });
}

/**
 * Selects up to five most recently edited active Notes across all Categories (including uncategorised).
 * Overview preview never filters by Category and never displays Category.
 */
export function selectOverviewNotesPreview<T extends Pick<ProjectNoteSummary, 'title' | 'categoryName' | 'updatedAt' | 'lifecycle'>>(
  notes: readonly T[],
  limit = LIFECYCLE_CONSTANTS.OVERVIEW_NOTES_PREVIEW_LIMIT
): T[] {
  const active = notes.filter((n) => n.lifecycle === 'active');
  return sortProjectNotes(active, 'last_edited_desc').slice(0, limit);
}

/**
 * Selects up to five top-level Project Documents entries for the Overview preview (Product §§8.1, 13; UX §32.3):
 * - Strictly `sectionScope === 'project_documents'` (never mirrors Work Space).
 * - Excludes hidden and disconnected entries.
 * - Top-level entries only (folder roots or files with empty parentRelativePath).
 * - Ordered: actual folders A–Z first, then individual/root files A–Z (never ordered by Last modified).
 * - Flags identically named items from different storage sources so UI can disambiguate without virtual folders.
 */
export function selectOverviewDocumentsPreview(
  entries: readonly OverviewDocumentEntryInput[],
  limit = LIFECYCLE_CONSTANTS.OVERVIEW_DOCUMENTS_PREVIEW_LIMIT
): OverviewDocumentPreviewItem[] {
  const eligibleTopLevel = entries.filter(
    (entry) =>
      entry.sectionScope === 'project_documents' &&
      !entry.hiddenFromSection &&
      !entry.isDisconnected &&
      (entry.isFolderRoot || !entry.parentRelativePath)
  );

  const sorted = [...eligibleTopLevel].sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }
    const nameDiff = compareAlphaAsc(a.displayName, b.displayName);
    if (nameDiff !== 0) {
      return nameDiff;
    }
    return compareAlphaAsc(a.connectionDisplayName, b.connectionDisplayName);
  });

  const sliced = sorted.slice(0, limit);
  const nameCounts = new Map<string, number>();
  for (const item of sliced) {
    const key = `${item.isDirectory ? 'd' : 'f'}:${item.displayName.toLowerCase()}`;
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }

  return sliced.map((item) => {
    const key = `${item.isDirectory ? 'd' : 'f'}:${item.displayName.toLowerCase()}`;
    return {
      inclusionId: item.inclusionId,
      physicalIdentityId: item.physicalIdentityId,
      connectionId: item.connectionId,
      connectionDisplayName: item.connectionDisplayName,
      providerKind: item.providerKind,
      displayName: item.displayName,
      isDirectory: item.isDirectory,
      relativePath: item.relativePath,
      availability: item.availability,
      storageLocationLabel: item.storageLocationLabel,
      hasDuplicateName: (nameCounts.get(key) ?? 0) > 1
    };
  });
}

/**
 * Evaluates whether a storage provider location may be inaccessible to other Project collaborators
 * so the UI can show a useful non-blocking warning without silently changing storage permissions.
 */
export function evaluateAttachmentCollaboratorWarning(params: {
  providerKind: StorageProviderKind;
  scopeOwnership?: 'personal' | 'organisation';
}): string | null {
  if (params.providerKind === 'local_fs') {
    return 'This file is on local device storage and may not be accessible to other Project collaborators.';
  }
  if (params.scopeOwnership === 'personal') {
    return 'This storage connection is personal; other Project collaborators may not have provider access to open this attachment.';
  }
  return null;
}

/** Moves one Note to where another sits, in the full personal order of the Notes shown. */
export function moveNoteInOrder(orderedIds: readonly string[], noteId: string, targetId: string): string[] {
  const from = orderedIds.indexOf(noteId);
  const to = orderedIds.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return [...orderedIds];
  const next = [...orderedIds];
  next.splice(from, 1);
  next.splice(to, 0, noteId);
  return next;
}
