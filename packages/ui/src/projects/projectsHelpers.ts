import type { ProjectFacts, ProjectsSortBy, TrashSortBy } from '../explorer/projectFacts';
import { STORAGE_NAMES } from './FileParts';
import type { ProjectBrowserItem, ProjectSubsectionModel } from './ProjectsTypes';

export const PROJECT_TRASH_RETENTION_DAYS = 30;
export const MAX_SECTION_DEPTH = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the organisational hierarchy depth of a Subsection:
 * - Level 1: Section
 * - Level 2: Subsection directly under a Section (`!parentSubsectionId`)
 * - Level 3: Nested Subsection under a Level 2 Subsection (`Boolean(parentSubsectionId)`)
 */
export function getSubsectionDepth(
  sub: Pick<ProjectSubsectionModel, 'id' | 'parentSubsectionId'>,
  allSubsections: readonly Pick<ProjectSubsectionModel, 'id' | 'parentSubsectionId'>[]
): 2 | 3 {
  if (!sub.parentSubsectionId) return 2;
  const parent = allSubsections.find((s) => s.id === sub.parentSubsectionId);
  return parent ? 3 : 2;
}

export const naturalCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export interface TrashRetentionInfo {
  label: string;
  remainingMs: number;
  remainingDays: number;
  tone: 'neutral' | 'warning' | 'danger';
  trashedDateIso: string | null;
  scheduledPurgeIso: string | null;
}

/**
 * Computes remaining retention time from authoritative server timestamps (`trashedAt` / `scheduledPurgeAt`).
 * Never extends retention on refresh and never hardcodes a constant 30-day label.
 */
export function computeTrashRetention(
  trashedAt?: string | null,
  scheduledPurgeAt?: string | null,
  nowMs: number = Date.now(),
  retentionDays: number = PROJECT_TRASH_RETENTION_DAYS
): TrashRetentionInfo {
  const trashedMs = trashedAt ? Date.parse(trashedAt) : Number.NaN;
  const purgeMs = scheduledPurgeAt
    ? Date.parse(scheduledPurgeAt)
    : !Number.isNaN(trashedMs)
      ? trashedMs + retentionDays * DAY_MS
      : Number.NaN;

  if (Number.isNaN(purgeMs)) {
    return {
      label: `${retentionDays} days remaining`,
      remainingMs: retentionDays * DAY_MS,
      remainingDays: retentionDays,
      tone: 'neutral',
      trashedDateIso: trashedAt ?? null,
      scheduledPurgeIso: scheduledPurgeAt ?? null
    };
  }

  const remainingMs = Math.max(0, purgeMs - nowMs);
  const scheduledPurgeIso = new Date(purgeMs).toISOString();
  const trashedDateIso = !Number.isNaN(trashedMs) ? new Date(trashedMs).toISOString() : trashedAt ?? null;

  if (remainingMs === 0) {
    return {
      label: 'Scheduled for permanent deletion',
      remainingMs: 0,
      remainingDays: 0,
      tone: 'danger',
      trashedDateIso,
      scheduledPurgeIso
    };
  }
  if (remainingMs < DAY_MS) {
    return {
      label: 'Less than 24 hours remaining',
      remainingMs,
      remainingDays: 0,
      tone: 'danger',
      trashedDateIso,
      scheduledPurgeIso
    };
  }
  const days = Math.ceil(remainingMs / DAY_MS);
  const clampedDays = Math.min(retentionDays, Math.max(1, days));
  const tone: TrashRetentionInfo['tone'] = clampedDays <= 3 ? 'danger' : clampedDays <= 7 ? 'warning' : 'neutral';
  return {
    label: clampedDays === 1 ? '1 day remaining' : `${clampedDays} days remaining`,
    remainingMs,
    remainingDays: clampedDays,
    tone,
    trashedDateIso,
    scheduledPurgeIso
  };
}

function parseTimestamp(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function primaryStorageLabel(project: ProjectBrowserItem, facts?: ReadonlyMap<string, ProjectFacts>): string {
  const kinds = facts?.get(project.id)?.storage ?? [];
  if (kinds.length === 0) return '';
  return kinds.map((k) => STORAGE_NAMES[k] ?? k).join(', ');
}

/**
 * Sorts Projects within their current parent using natural alphabetical ordering and consistent missing-metadata handling.
 */
export function sortProjects(
  list: readonly ProjectBrowserItem[],
  sortBy: ProjectsSortBy = 'name',
  direction: 'asc' | 'desc' = 'asc',
  facts?: ReadonlyMap<string, ProjectFacts>
): ProjectBrowserItem[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') {
      cmp = naturalCollator.compare(a.name, b.name);
    } else if (sortBy === 'created_at') {
      const ta = parseTimestamp(a.createdAt);
      const tb = parseTimestamp(b.createdAt);
      if (ta === null && tb === null) cmp = 0;
      else if (ta === null) return 1;
      else if (tb === null) return -1;
      else cmp = ta - tb;
    } else if (sortBy === 'storage') {
      const sa = primaryStorageLabel(a, facts);
      const sb = primaryStorageLabel(b, facts);
      if (!sa && !sb) cmp = 0;
      else if (!sa) return 1;
      else if (!sb) return -1;
      else cmp = naturalCollator.compare(sa, sb);
    }
    if (cmp !== 0) return cmp * factor;
    return naturalCollator.compare(a.name, b.name);
  });
}

export function sortTrashedProjects(
  list: readonly ProjectBrowserItem[],
  sortBy: TrashSortBy = 'deleted_at',
  direction: 'asc' | 'desc' = 'desc',
  nowMs: number = Date.now()
): ProjectBrowserItem[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') {
      cmp = naturalCollator.compare(a.name, b.name);
    } else if (sortBy === 'deleted_at') {
      const ta = parseTimestamp(a.trashedAt);
      const tb = parseTimestamp(b.trashedAt);
      if (ta === null && tb === null) cmp = 0;
      else if (ta === null) return 1;
      else if (tb === null) return -1;
      else cmp = ta - tb;
    } else if (sortBy === 'remaining') {
      const ra = computeTrashRetention(a.trashedAt, a.scheduledPurgeAt, nowMs).remainingMs;
      const rb = computeTrashRetention(b.trashedAt, b.scheduledPurgeAt, nowMs).remainingMs;
      cmp = ra - rb;
    }
    if (cmp !== 0) return cmp * factor;
    return naturalCollator.compare(a.name, b.name);
  });
}
