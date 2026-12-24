/**
 * Phase 16 — Personal Boards & Pinned Domain Rules
 * Authority: Product §§5.1-5.2, 21-24; UX §§20A.1-20A.8, 27, 34.3; Tech §§20, 22.1-22.2
 */

export type BoardLayout = 'stacked' | 'grid';
export type BoardListSort = 'name_asc' | 'name_desc' | 'last_edited_desc' | 'custom';

/** Exact 12 Browse labels for the Universal Add Items picker (UX §20A.5) */
export const BOARD_BROWSE_CATEGORIES = [
  'Projects',
  'Project Work Space',
  'Project Documents',
  'Project Notes',
  'Tasks',
  'Schedule',
  'Meetings',
  'Project Library',
  'Library',
  'Members',
  'Teams',
  'Contacts'
] as const;

export type BoardBrowseCategory = (typeof BOARD_BROWSE_CATEGORIES)[number];

/** What Pin takes. Tasks, Notes, Boards and Meetings were added by the owner on 2026-12-24. */
export const ELIGIBLE_PIN_KINDS = [
  'project',
  'work_space_file',
  'work_space_folder',
  'project_library_item',
  'organisation_library_item',
  'project_document',
  'project_note',
  'task',
  'board',
  'meeting'
] as const;

export type EligiblePinKind = (typeof ELIGIBLE_PIN_KINDS)[number];

export function isEligiblePinKind(kind: string): kind is EligiblePinKind {
  return (ELIGIBLE_PIN_KINDS as readonly string[]).includes(kind);
}

export interface BoardSummaryItem {
  id: string;
  name: string;
  description: string;
  layout: BoardLayout;
  sortOrder: number;
  rowRevision: number;
  lifecycle: 'active' | 'trashed';
  updatedAt: string;
}

export interface BoardSectionItem {
  id: string;
  boardId: string;
  name: string;
  sortOrder: number;
  isCollapsed: boolean;
}

export const BOARD_WORK_SPACE_PROGRESS_VALUES = [
  'Not Started',
  'In Progress',
  'Nearly Complete',
  'Complete'
] as const;

export type BoardWorkSpaceProgressValue = (typeof BOARD_WORK_SPACE_PROGRESS_VALUES)[number];

export const BOARD_TASK_STATUS_VALUES = [
  'to_do',
  'in_progress',
  'completed'
] as const;

export type BoardTaskStatusValue = (typeof BOARD_TASK_STATUS_VALUES)[number];

export function isEligibleProgressTargetKind(kind: string): kind is 'work_space_file' | 'task' {
  return kind === 'work_space_file' || kind === 'task';
}

export interface BoardPlacementItem {
  id: string;
  boardId: string;
  sectionId: string | null;
  targetKind: string;
  targetId: string;
  projectId: string | null;
  label: string;
  status: 'active' | 'unavailable';
  unavailableReason: string | null;
  sortOrder: number;
  /** Live source Progress (work_space_file) or Task status (task); null/undefined for other kinds or unavailable */
  progress?: string | null;
  /** Server-evaluated hint for whether the current account may edit the source Progress/status */
  canEditProgress?: boolean;
}

export interface UserPinItem {
  id: string;
  targetKind: EligiblePinKind | string;
  targetId: string;
  projectId: string | null;
  label: string;
  sortOrder: number;
  createdAt: string;
  status?: 'active' | 'unavailable';
  sectionScope?: string | null;
  isFolder?: boolean;
}

export function sortBoards(
  boards: readonly BoardSummaryItem[],
  sortBy: BoardListSort = 'name_asc'
): BoardSummaryItem[] {
  const copy = [...boards];
  if (sortBy === 'custom') {
    return copy.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }
  if (sortBy === 'last_edited_desc') {
    return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  if (sortBy === 'name_desc') {
    return copy.sort((a, b) => b.name.localeCompare(a.name, undefined, { sensitivity: 'base' }));
  }
  return copy.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export function computeDuplicateBoardName(baseName: string, existingNames: readonly string[]): string {
  const normalized = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const firstCandidate = `${baseName.trim()} (Copy)`;
  if (!normalized.has(firstCandidate.toLowerCase())) return firstCandidate;
  let idx = 2;
  while (normalized.has(`${baseName.trim()} (Copy ${idx})`.toLowerCase())) {
    idx += 1;
  }
  return `${baseName.trim()} (Copy ${idx})`;
}

/**
 * Validates moving a placement to a destination Section (or unsectioned area).
 * Returns exact locked rejection copy on duplicate destination (UX §20A.4).
 */
export function validatePlacementMove(
  existingPlacements: readonly Pick<BoardPlacementItem, 'id' | 'sectionId' | 'targetKind' | 'targetId'>[],
  movingPlacementId: string,
  targetSectionId: string | null
): { allowed: boolean; reason?: string } {
  const moving = existingPlacements.find((p) => p.id === movingPlacementId);
  if (!moving) return { allowed: false, reason: 'Placement not found' };
  const duplicate = existingPlacements.some(
    (p) =>
      p.id !== movingPlacementId &&
      p.sectionId === targetSectionId &&
      p.targetKind === moving.targetKind &&
      p.targetId === moving.targetId
  );
  if (duplicate) {
    return {
      allowed: false,
      reason: targetSectionId
        ? 'This section already contains this item.'
        : 'This board area already contains this item.'
    };
  }
  return { allowed: true };
}
