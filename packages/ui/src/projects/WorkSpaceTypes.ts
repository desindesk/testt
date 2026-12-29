import type { ProjectsViewPreferences } from '../explorer/projectFacts';

export type WorkSpaceAvailabilityState =
  | 'available'
  | 'temporarily_unavailable'
  | 'storage_unavailable'
  | 'reauth_required'
  | 'permission_revoked'
  | 'provider_permission_revoked'
  | 'disconnected'
  | 'physically_deleted'
  | 'identity_ambiguous'
  | 'unindexed_unsupported';

export type WorkSpaceProgressValue =
  | 'Not Started'
  | 'In Progress'
  | 'Nearly Complete'
  | 'Complete';

export type WorkSpaceSortField = 'name' | 'stage' | 'progress';

export type WorkSpaceMetadataColumn = 'description' | 'stage' | 'progress' | 'application' | 'referenceNumber' | 'storage';

export interface OthersSectionModel {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
}

export interface WorkSpaceViewPreferences {
  viewMode: 'details' | 'tiles';
  sortBy: WorkSpaceSortField;
  sortDirection: 'asc' | 'desc';
  hiddenColumns: WorkSpaceMetadataColumn[];
  /** Storage is off until a person asks for it. */
  showStorage: boolean;
  columnWidths: Record<string, number>;
  /** The columns after the name, in this person's order. */
  columnOrder: WorkSpaceMetadataColumn[];
  hideFolderCounts: boolean;
  expandedFolderKeys: string[];
}

/** One saved record holds independent view choices for Project Files, standalone Projects, standalone Others, and both sections inside All / My Work. */
export interface SavedViewPreferences extends WorkSpaceViewPreferences {
  workspaceView?: Partial<WorkSpaceViewPreferences>;
  projectsView?: ProjectsViewPreferences;
  myWorkProjectsView?: ProjectsViewPreferences;
  myWorkOthersView?: Partial<WorkSpaceViewPreferences>;
  othersSections?: OthersSectionModel[];
  othersSectionAssignments?: Record<string, string>;
}

export const DEFAULT_FILE_VIEW: WorkSpaceViewPreferences = {
  viewMode: 'details', sortBy: 'name', sortDirection: 'asc', hiddenColumns: [], showStorage: false, columnWidths: {}, columnOrder: [], hideFolderCounts: false, expandedFolderKeys: []
};
/** Stage, Progress, Application and Reference No. are Project Files columns by default; Others starts with Name and Description. */
export const WORKSPACE_FILE_VIEW: WorkSpaceViewPreferences = { ...DEFAULT_FILE_VIEW, hiddenColumns: ['stage', 'progress', 'application', 'referenceNumber'] };

export interface WorkSpaceFilterState {
  stage?: string;
  progress?: WorkSpaceProgressValue | '__UNSET__';
  application?: string;
}

export interface WorkSpaceEntryItem {
  inclusionId: string;
  sourceIdentityId: string;
  overlappingInclusionIds: string[];
  connectionId: string;
  connectionDisplayName: string;
  providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
  relativePath: string;
  parentRelativePath: string;
  isDirectory: boolean;
  isFolderRoot: boolean;
  displayName: string;
  availability: WorkSpaceAvailabilityState;
  hiddenFromSection: boolean;
  detectedApplication: string;
  fileSizeBytes: number | null;
  description: string | null;
  stage: string | null;
  progress: WorkSpaceProgressValue | null;
  referenceNumber: string | null;
  rowRevision: number;
  fieldRevisions: Record<string, number>;
  lastModifiedAt: string | null;
  storageLocationLabel: string | null;
  pinned: boolean;
  /** Only chosen people open this folder. */
  locked?: boolean;
  syncState?: string;
  /** In a folder on another computer, so it cannot be opened here. */
  elsewhere?: boolean;
}

export interface WorkSpaceConnectionSummary {
  connectionId: string;
  providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
  displayName: string;
  state: string;
  entryCount: number;
  isFolderRoot: boolean;
  disconnectedAt: string | null;
  /** Where the folder is on this computer, in the desktop app only. */
  storageLocationLabel?: string | null;
  diagnosticMessage?: string;
  /** It holds more than the app reads, so the list is not complete. */
  partlyRead?: boolean;
}

export interface WorkSpaceApprovedStage {
  id: string;
  label: string;
  sortOrder: number;
}

export interface WorkSpaceDashboardSummaryView {
  totalVisibleFiles: number;
  byStage: Array<{ label: string; count: number }>;
  byProgress: Array<{ label: 'Not set' | WorkSpaceProgressValue; count: number }>;
}

export interface WorkSpaceConflictPrompt {
  inclusionId: string;
  fileName: string;
  conflictingFields: string[];
  authoritativeRevision: number;
  authoritativeContent: {
    description: string | null;
    stage: string | null;
    progress: WorkSpaceProgressValue | null;
    referenceNumber: string | null;
    fieldRevisions: Record<string, number>;
  };
  localPatch: {
    description?: string | null;
    stage?: string | null;
    progress?: WorkSpaceProgressValue | null;
    referenceNumber?: string | null;
  };
}
