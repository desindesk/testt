import { ProjectId } from '../identities';

/**
 * Operations that MUST execute online against authoritative server state and NEVER via offline sync queues
 * (Product §§3A.2, 22, 23; Tech Spec §§6.5, 35.5).
 */
export const ONLINE_ONLY_SYNC_OPERATIONS = new Set<string>([
  'grant_project_access',
  'revoke_project_access',
  'link_org_team',
  'unlink_org_team',
  'change_member_role',
  'add_owner',
  'transfer_primary_ownership',
  'remove_owner',
  'change_billing',
  'request_export',
  'delete_organisation'
]);

export function isOnlineOnlySyncOperation(operationType: string): boolean {
  return ONLINE_ONLY_SYNC_OPERATIONS.has(operationType);
}

export const SAFE_SCALAR_TASK_FIELDS = [
  'title',
  'description',
  'status',
  'dueDate',
  'priority'
] as const;

export type SafeScalarTaskField = (typeof SAFE_SCALAR_TASK_FIELDS)[number];

export interface TaskScalarState {
  title: string;
  description: string;
  status: 'open' | 'in_progress' | 'completed' | 'cancelled';
  dueDate: string | null;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  fieldRevisions: Record<SafeScalarTaskField, number>;
}

export type TaskFieldMergeResult =
  | {
      outcome: 'merged';
      mergedState: TaskScalarState;
      bumpedFields: SafeScalarTaskField[];
    }
  | {
      outcome: 'conflict';
      conflictingFields: SafeScalarTaskField[];
    };

/**
 * Deterministic field-level optimistic merge for simple Tasks (Tech Spec §35.5, §38 SYNC-01):
 * - Independently changed scalar fields with matching field base revision merge safely without overwriting unrelated fields.
 * - Same-field concurrent edits yield a conflict so neither edit is silently overwritten (NO blind LWW).
 */
export function evaluateTaskScalarFieldMerge(params: {
  current: TaskScalarState;
  patch: Partial<Omit<TaskScalarState, 'fieldRevisions'>>;
  baseFieldRevisions: Partial<Record<SafeScalarTaskField, number>>;
  fallbackBaseRevision: number;
}): TaskFieldMergeResult {
  const { current, patch, baseFieldRevisions, fallbackBaseRevision } = params;
  const changedFields: SafeScalarTaskField[] = [];

  for (const field of SAFE_SCALAR_TASK_FIELDS) {
    if (patch[field] !== undefined && patch[field] !== current[field]) {
      changedFields.push(field);
    }
  }

  const conflictingFields: SafeScalarTaskField[] = [];
  for (const field of changedFields) {
    const expectedFieldRev = baseFieldRevisions[field] ?? fallbackBaseRevision;
    const actualFieldRev = current.fieldRevisions[field] ?? 1;
    if (expectedFieldRev !== actualFieldRev) {
      conflictingFields.push(field);
    }
  }

  if (conflictingFields.length > 0) {
    return { outcome: 'conflict', conflictingFields };
  }

  const nextFieldRevisions = { ...current.fieldRevisions };
  const mergedState: TaskScalarState = {
    title: patch.title !== undefined ? patch.title : current.title,
    description: patch.description !== undefined ? patch.description : current.description,
    status: patch.status !== undefined ? patch.status : current.status,
    dueDate: patch.dueDate !== undefined ? patch.dueDate : current.dueDate,
    priority: patch.priority !== undefined ? patch.priority : current.priority,
    fieldRevisions: nextFieldRevisions
  };

  for (const field of changedFields) {
    nextFieldRevisions[field] = (nextFieldRevisions[field] ?? 1) + 1;
  }

  return {
    outcome: 'merged',
    mergedState,
    bumpedFields: changedFields
  };
}

export interface HierarchyLocationTarget {
  sectionId: string | null;
  subsectionId: string | null;
}

/**
 * Resolves Project restoration destination in Shared Project Hierarchy (Product §8.3):
 * Return to previous subsection if both section & subsection survive; else nearest surviving parent section; else Ungrouped.
 */
export function computeProjectRestoreHierarchyTarget(params: {
  previousSectionId: string | null;
  previousSubsectionId: string | null;
  survivingSections: ReadonlySet<string>;
  survivingSubsections: ReadonlyMap<string, string>; // subsectionId -> sectionId
}): HierarchyLocationTarget {
  const { previousSectionId, previousSubsectionId, survivingSections, survivingSubsections } = params;

  if (
    previousSubsectionId &&
    previousSectionId &&
    survivingSections.has(previousSectionId) &&
    survivingSubsections.get(previousSubsectionId) === previousSectionId
  ) {
    return { sectionId: previousSectionId, subsectionId: previousSubsectionId };
  }

  if (previousSectionId && survivingSections.has(previousSectionId)) {
    return { sectionId: previousSectionId, subsectionId: null };
  }

  return { sectionId: null, subsectionId: null };
}

export interface BoardPlacementInvariantEntry {
  id: string;
  sectionName: string;
  targetKind: 'project' | 'project_note' | 'task' | 'source_inclusion';
  targetId: string;
}

/**
 * Validates Personal Board placement uniqueness per section (T-PERS-04, Tech §35.5):
 * The same target may exist in distinct sections on a Board, never twice in the same section.
 */
export function canPlaceOnBoardSection(params: {
  existingPlacements: readonly BoardPlacementInvariantEntry[];
  sectionName: string;
  targetKind: BoardPlacementInvariantEntry['targetKind'];
  targetId: string;
  movingFromPlacementId?: string;
}): { allowed: boolean; conflictPlacementId?: string } {
  const normalizedSection = params.sectionName.trim();
  const duplicate = params.existingPlacements.find(
    (p) =>
      p.id !== params.movingFromPlacementId &&
      p.sectionName.trim() === normalizedSection &&
      p.targetKind === params.targetKind &&
      p.targetId === params.targetId
  );
  if (duplicate) {
    return { allowed: false, conflictPlacementId: duplicate.id };
  }
  return { allowed: true };
}

export interface ProjectHierarchyNodeSummary {
  projectId: ProjectId;
  sectionId: string | null;
  subsectionId: string | null;
}
