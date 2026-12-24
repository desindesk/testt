import {
  PhysicalSourceIdentityId,
  SourceConnectionId,
  SourceInclusionId
} from '../identities';
import {
  OrganisationRole,
  PhysicalOperationState,
  SectionScopeKind,
  SourceAvailabilityState,
  StorageProviderKind,
  WorkSpaceProgress
} from '../types';

export interface PhysicalIdentityEvidence {
  providerKind: StorageProviderKind;
  providerObjectId?: string;
  osDeviceId?: string;
  osInode?: string;
  sizeBytes?: number;
  headerSha256?: string;
  observedName: string;
  lastModifiedAt?: string;
}

export interface SourceInclusionRecord {
  inclusionId: SourceInclusionId;
  connectionId: SourceConnectionId;
  physicalIdentityId: PhysicalSourceIdentityId;
  sectionScope: SectionScopeKind;
  isFolderRoot: boolean;
  displayName: string;
  availability: SourceAvailabilityState;
  hiddenFromSection: boolean;
  isDisconnected: boolean;
}

export interface SectionFileContextRecord {
  inclusionId: SourceInclusionId;
  sectionScope: SectionScopeKind;
  description?: string;
  stage?: string;
  progress?: WorkSpaceProgress;
  referenceNumber?: string;
  detectedApplication?: string;
}

export interface DeduplicatedSectionEntry {
  physicalIdentityId: PhysicalSourceIdentityId;
  primaryInclusionId: SourceInclusionId;
  overlappingInclusionIds: SourceInclusionId[];
  displayName: string;
  isFolderRoot: boolean;
  availability: SourceAvailabilityState;
  hiddenFromSection: boolean;
}

/**
 * Verifies whether newly observed physical file evidence confidently matches prior identity.
 * Path, filename, or mtime alone NEVER qualifies as 'certain' (Product §15; Tech §7.2).
 */
export function evaluatePhysicalIdentityConfidence(
  previous: PhysicalIdentityEvidence,
  observed: PhysicalIdentityEvidence
): 'certain' | 'ambiguous' {
  if (previous.providerKind !== observed.providerKind) {
    return 'ambiguous';
  }

  if (previous.providerObjectId && observed.providerObjectId) {
    return previous.providerObjectId === observed.providerObjectId ? 'certain' : 'ambiguous';
  }

  if (previous.osDeviceId && previous.osInode && observed.osDeviceId && observed.osInode) {
    const sameInode =
      previous.osDeviceId === observed.osDeviceId && previous.osInode === observed.osInode;
    if (!sameInode) {
      return 'ambiguous';
    }
    if (
      previous.headerSha256 &&
      observed.headerSha256 &&
      previous.headerSha256 !== observed.headerSha256 &&
      previous.sizeBytes === observed.sizeBytes
    ) {
      return 'ambiguous';
    }
    return 'certain';
  }

  return 'ambiguous';
}

/**
 * Visually deduplicates overlapping source inclusions within a single section without
 * discarding any underlying inclusion rows (Product §14.3, §15.1; Tech §5.2).
 */
export function deduplicateSectionInclusions(
  inclusions: readonly SourceInclusionRecord[],
  sectionScope: SectionScopeKind
): DeduplicatedSectionEntry[] {
  const byPhysical = new Map<PhysicalSourceIdentityId, DeduplicatedSectionEntry>();

  for (const inc of inclusions) {
    if (inc.sectionScope !== sectionScope || inc.isDisconnected) {
      continue;
    }
    const existing = byPhysical.get(inc.physicalIdentityId);
    if (!existing) {
      byPhysical.set(inc.physicalIdentityId, {
        physicalIdentityId: inc.physicalIdentityId,
        primaryInclusionId: inc.inclusionId,
        overlappingInclusionIds: [inc.inclusionId],
        displayName: inc.displayName,
        isFolderRoot: inc.isFolderRoot,
        availability: inc.availability,
        hiddenFromSection: inc.hiddenFromSection
      });
    } else {
      existing.overlappingInclusionIds.push(inc.inclusionId);
      if (inc.availability === 'available' && existing.availability !== 'available') {
        existing.availability = 'available';
      }
      existing.hiddenFromSection = existing.hiddenFromSection && inc.hiddenFromSection;
    }
  }

  return Array.from(byPhysical.values());
}

/**
 * Enforces Library master transfer constraints (Product §§11–12; UX §34.4):
 * - No direct Project Library -> Organisation Library transfer
 * - No direct Project Library -> another Project Library transfer
 */
export function isLibraryTransferAllowed(params: {
  sourceSection: SectionScopeKind;
  destinationSection: SectionScopeKind;
  sourceProjectId?: string;
  destinationProjectId?: string;
  operation: 'copy' | 'move';
}): { allowed: boolean; reason?: string } {
  const { sourceSection, destinationSection, sourceProjectId, destinationProjectId, operation } = params;

  if (sourceSection === 'organisation_library' && operation === 'move') {
    return {
      allowed: false,
      reason: 'Organisation Library masters must be copied physically, not moved into Project work'
    };
  }

  if (sourceSection === 'project_library' && destinationSection === 'organisation_library') {
    return {
      allowed: false,
      reason: 'Direct Project Library to Organisation Library transfer is not permitted in MVP'
    };
  }

  if (
    sourceSection === 'project_library' &&
    destinationSection === 'project_library' &&
    sourceProjectId &&
    destinationProjectId &&
    sourceProjectId !== destinationProjectId
  ) {
    return {
      allowed: false,
      reason: 'Direct cross-Project Library transfer is not permitted in MVP'
    };
  }

  return { allowed: true };
}

export interface ProviderCapabilityAssessment {
  providerKind: StorageProviderKind;
  implemented: boolean;
  isCloudProvider: boolean;
  isSharedNetwork: boolean;
  supportsTrash: boolean;
  requiresPerDeviceMapping: boolean;
  requiresExplicitOAuth?: boolean;
  unavailableReason?: string;
}

/**
 * Declares storage provider capabilities across OS-native (Local/NAS SMB) and HTTP OAuth cloud adapters
 * (`google_drive`, `onedrive`, `dropbox`) while keeping login identity separate from storage consent (Phase 06 §7).
 */
export function assessProviderCapabilities(providerKind: StorageProviderKind): ProviderCapabilityAssessment {
  switch (providerKind) {
    case 'local_fs':
      return {
        providerKind,
        implemented: true,
        isCloudProvider: false,
        isSharedNetwork: false,
        supportsTrash: true,
        requiresPerDeviceMapping: true,
        requiresExplicitOAuth: false
      };
    case 'nas_smb':
      return {
        providerKind,
        implemented: true,
        isCloudProvider: false,
        isSharedNetwork: true,
        supportsTrash: false,
        requiresPerDeviceMapping: true,
        requiresExplicitOAuth: false
      };
    case 'google_drive':
    case 'onedrive':
    case 'dropbox':
      return {
        providerKind,
        implemented: true,
        isCloudProvider: true,
        isSharedNetwork: true,
        supportsTrash: true,
        requiresPerDeviceMapping: false,
        requiresExplicitOAuth: true
      };
  }
}

export const PHYSICAL_OP_ALLOWED_TRANSITIONS: Record<
  PhysicalOperationState,
  readonly PhysicalOperationState[]
> = {
  proposed: ['precondition_checked', 'blocked', 'failed_precondition', 'cancelled'],
  precondition_checked: ['approved', 'blocked', 'failed_precondition', 'cancelled'],
  approved: ['executing', 'blocked', 'failed_precondition', 'cancelled'],
  executing: ['verifying', 'partial_requires_review', 'uncertain', 'needs_reconciliation', 'cancelled'],
  verifying: ['confirmed', 'partial_requires_review', 'uncertain', 'needs_reconciliation'],
  confirmed: [],
  partial_requires_review: ['needs_reconciliation', 'confirmed', 'cancelled'],
  uncertain: ['needs_reconciliation', 'confirmed', 'partial_requires_review'],
  needs_reconciliation: ['confirmed', 'partial_requires_review', 'cancelled'],
  blocked: [],
  failed_precondition: [],
  cancelled: []
};

export function transitionPhysicalOpState(
  current: PhysicalOperationState,
  next: PhysicalOperationState
): PhysicalOperationState {
  if (current === next) return current;
  const allowed = PHYSICAL_OP_ALLOWED_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new Error(`Invalid physical operation transition: ${current} -> ${next}`);
  }
  return next;
}

/**
 * Returns true if derived preview/search/index caches MUST be invalidated immediately (Phase 06 §24).
 */
export function shouldInvalidateDerivedArtifacts(params: {
  availability: SourceAvailabilityState;
  hiddenFromSection?: boolean;
  disconnected?: boolean;
}): boolean {
  if (params.hiddenFromSection || params.disconnected) {
    return true;
  }
  return (
    params.availability === 'disconnected' ||
    params.availability === 'permission_revoked' ||
    params.availability === 'provider_permission_revoked' ||
    params.availability === 'physically_deleted' ||
    params.availability === 'identity_ambiguous' ||
    params.availability === 'reauth_required'
  );
}

/**
 * Enforces Organisation Library master write protection alongside Section transfer rules (Product §22, §12).
 */
export function evaluateLibraryOperationPolicy(params: {
  actorRole: OrganisationRole;
  sourceSection: SectionScopeKind;
  destinationSection: SectionScopeKind;
  sourceProjectId?: string;
  destinationProjectId?: string;
  operation: 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
}): { allowed: boolean; reason?: string } {
  const { actorRole, sourceSection, destinationSection, sourceProjectId, destinationProjectId, operation } =
    params;

  if (destinationSection === 'organisation_library' && actorRole === 'member') {
    return {
      allowed: false,
      reason: 'Organisation Library master storage is read-only for ordinary Members'
    };
  }

  if (
    sourceSection === 'organisation_library' &&
    (operation === 'rename' || operation === 'delete_from_storage') &&
    actorRole === 'member'
  ) {
    return {
      allowed: false,
      reason: 'Ordinary Members cannot rename or delete Organisation Library masters'
    };
  }

  if (operation === 'copy' || operation === 'move') {
    return isLibraryTransferAllowed({
      sourceSection,
      destinationSection,
      sourceProjectId,
      destinationProjectId,
      operation
    });
  }

  return { allowed: true };
}

export type WorkSpaceSortBy = 'name' | 'stage' | 'progress' | 'application' | 'type' | 'size';

export type WorkSpaceMetadataColumnKey =
  | 'description'
  | 'stage'
  | 'progress'
  | 'referenceNumber'
  | 'application'
  | 'type'
  | 'size'
  | 'availability';

export const DEFAULT_WORK_SPACE_COLUMN_ORDER: readonly WorkSpaceMetadataColumnKey[] = [
  'description',
  'stage',
  'progress',
  'type',
  'size',
  'availability',
  'referenceNumber',
  'application'
];

/** The type of a file as people name it, from its extension: "DWG", "PDF". Empty without one. */
export function fileTypeOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 && dot < fileName.length - 1 ? fileName.slice(dot + 1).toUpperCase() : '';
}

export interface WorkSpaceFilterCriteria {
  stage?: string | '__UNSET__';
  progress?: WorkSpaceProgress | '__UNSET__';
  application?: string;
}

export interface WorkSpaceApplicationDetection {
  detectedApplication: string;
  textExtractionSupported: boolean;
  /** Phase 07 §18: Extension inference never proves app installation or binary content understanding */
  contentUnderstood: boolean;
}

const STUDIO_EXTENSION_APPS: ReadonlyArray<{
  extensions: readonly string[];
  app: string;
  textSupported: boolean;
}> = [
  { extensions: ['.dwg'], app: 'AutoCAD', textSupported: false },
  { extensions: ['.dxf'], app: 'CAD Exchange', textSupported: false },
  { extensions: ['.rvt', '.rfa', '.rte'], app: 'Autodesk Revit', textSupported: false },
  { extensions: ['.skp', '.skb'], app: 'SketchUp', textSupported: false },
  { extensions: ['.3dm'], app: 'Rhino 3D', textSupported: false },
  { extensions: ['.ifc'], app: 'BIM IFC', textSupported: false },
  { extensions: ['.psd', '.psb'], app: 'Adobe Photoshop', textSupported: false },
  { extensions: ['.ai', '.eps'], app: 'Adobe Illustrator', textSupported: false },
  { extensions: ['.indd', '.idml'], app: 'Adobe InDesign', textSupported: false },
  { extensions: ['.shp', '.qgs', '.qgz', '.geojson', '.kml', '.kmz', '.gpkg'], app: 'GIS', textSupported: false },
  { extensions: ['.pdf'], app: 'PDF Document', textSupported: true },
  { extensions: ['.png', '.jpg', '.jpeg', '.tif', '.tiff', '.exr', '.webp', '.bmp'], app: 'Render / Image', textSupported: false },
  { extensions: ['.docx', '.doc'], app: 'Word Document', textSupported: true },
  { extensions: ['.xlsx', '.xls', '.csv'], app: 'Excel Spreadsheet', textSupported: true },
  { extensions: ['.pptx', '.ppt'], app: 'PowerPoint Presentation', textSupported: true },
  { extensions: ['.txt'], app: 'Plain Text', textSupported: true },
  { extensions: ['.md'], app: 'Markdown', textSupported: true }
];

export function detectApplicationFromFileName(fileName: string): WorkSpaceApplicationDetection {
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : '';
  for (const item of STUDIO_EXTENSION_APPS) {
    if (item.extensions.includes(ext)) {
      return {
        detectedApplication: item.app,
        textExtractionSupported: item.textSupported,
        contentUnderstood: item.textSupported
      };
    }
  }
  return {
    detectedApplication: 'Other File',
    textExtractionSupported: false,
    contentUnderstood: false
  };
}

export interface SortableWorkSpaceFileRow {
  name: string;
  stage?: string | null;
  progress?: WorkSpaceProgress | null;
  application?: string | null;
  sizeBytes?: number | null;
}

const PROGRESS_SORT_RANK: Record<WorkSpaceProgress, number> = {
  'Not Started': 1,
  'In Progress': 2,
  'Nearly Complete': 3,
  Complete: 4
};

/** Files without the value come last in both directions, as an empty value says nothing about order. */
export function sortWorkSpaceFiles<T extends SortableWorkSpaceFileRow>(
  files: readonly T[],
  sortBy: WorkSpaceSortBy = 'name',
  direction: 'asc' | 'desc' = 'asc'
): T[] {
  const names = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
  const turn = direction === 'desc' ? -1 : 1;
  const valueOf = (file: T): string | number | null => {
    if (sortBy === 'progress') return file.progress ? PROGRESS_SORT_RANK[file.progress] : null;
    if (sortBy === 'size') return file.sizeBytes ?? null;
    if (sortBy === 'type') return fileTypeOf(file.name) || null;
    return sortBy === 'name' ? null : file[sortBy]?.trim() || null;
  };
  return files
    .map((file) => ({ file, value: valueOf(file) }))
    .sort((a, b) => {
      if (a.value !== b.value) {
        if (a.value === null) return 1;
        if (b.value === null) return -1;
        const order = typeof a.value === 'number' && typeof b.value === 'number' ? a.value - b.value : names.compare(String(a.value), String(b.value));
        if (order) return order * turn;
      }
      return names.compare(a.file.name, b.file.name) * (sortBy === 'name' ? turn : 1);
    })
    .map(({ file }) => file);
}

export function filterWorkSpaceFiles<T extends SortableWorkSpaceFileRow>(
  files: readonly T[],
  filter: WorkSpaceFilterCriteria
): T[] {
  return files.filter((row) => {
    if (filter.stage) {
      if (filter.stage === '__UNSET__') {
        if (row.stage && row.stage.trim().length > 0) return false;
      } else if ((row.stage ?? '') !== filter.stage) {
        return false;
      }
    }
    if (filter.progress) {
      if (filter.progress === '__UNSET__') {
        if (row.progress) return false;
      } else if (row.progress !== filter.progress) {
        return false;
      }
    }
    if (filter.application) {
      if ((row.application ?? '') !== filter.application) return false;
    }
    return true;
  });
}

export interface WorkSpaceDashboardSummary {
  totalVisibleFiles: number;
  byStage: Array<{ label: string; count: number }>;
  byProgress: Array<{
    label: 'Not set' | WorkSpaceProgress;
    count: number;
  }>;
}

/**
 * Exposes authorised Stage & Progress file aggregates for the Project Dashboard hook (§28).
 * Distinctly represents missing Stage or Progress as 'Not set' (NEVER merges unset Progress into Not Started).
 */
export function computeProjectWorkSpaceDashboardSummary(
  visibleNonDirectoryFiles: ReadonlyArray<{
    stage?: string | null;
    progress?: WorkSpaceProgress | null;
    hiddenFromSection?: boolean;
  }>
): WorkSpaceDashboardSummary {
  const stageCounts = new Map<string, number>();
  const progressCounts = new Map<'Not set' | WorkSpaceProgress, number>([
    ['Not set', 0],
    ['Not Started', 0],
    ['In Progress', 0],
    ['Nearly Complete', 0],
    ['Complete', 0]
  ]);

  let totalVisibleFiles = 0;
  for (const file of visibleNonDirectoryFiles) {
    if (file.hiddenFromSection) continue;
    totalVisibleFiles += 1;

    const stageLabel = file.stage && file.stage.trim().length > 0 ? file.stage.trim() : 'Not set';
    stageCounts.set(stageLabel, (stageCounts.get(stageLabel) ?? 0) + 1);

    const progressLabel: 'Not set' | WorkSpaceProgress = file.progress ?? 'Not set';
    progressCounts.set(progressLabel, (progressCounts.get(progressLabel) ?? 0) + 1);
  }

  return {
    totalVisibleFiles,
    byStage: Array.from(stageCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => {
        if (a.label === 'Not set') return 1;
        if (b.label === 'Not set') return -1;
        return a.label.localeCompare(b.label);
      }),
    byProgress: Array.from(progressCounts.entries())
      .filter(([, count]) => count > 0 || totalVisibleFiles === 0)
      .map(([label, count]) => ({ label, count }))
  };
}
