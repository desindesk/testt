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

export type WorkSpaceSortField = 'name' | 'stage' | 'progress' | 'application';

export type WorkSpaceMetadataColumn =
  | 'description'
  | 'stage'
  | 'progress'
  | 'referenceNumber'
  | 'application';

export interface WorkSpaceViewPreferences {
  showFolderCounts: boolean;
  sortBy: WorkSpaceSortField;
  columnOrder: WorkSpaceMetadataColumn[];
  columnWidths: Record<string, number>;
  expandedFolderKeys: string[];
}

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
  description: string | null;
  stage: string | null;
  progress: WorkSpaceProgressValue | null;
  referenceNumber: string | null;
  rowRevision: number;
  fieldRevisions: Record<string, number>;
  lastModifiedAt: string | null;
  storageLocationLabel: string | null;
  pinned: boolean;
  syncState?: string;
}

export interface WorkSpaceConnectionSummary {
  connectionId: string;
  providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
  displayName: string;
  state: string;
  entryCount: number;
  isFolderRoot: boolean;
  disconnectedAt: string | null;
  diagnosticMessage?: string;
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
