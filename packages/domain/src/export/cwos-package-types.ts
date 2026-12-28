export const CWOS_PACKAGE_EXTENSION = '.cwos';
export const CWOS_PACKAGE_MIME = 'application/vnd.cwos.project-package';
export const CWOS_PACKAGE_FORMAT_ID = 'cwos-project-package';
export const CWOS_PACKAGE_CURRENT_VERSION = 1;
export const CWOS_PACKAGE_MIN_APP_VERSION = '0.1.0';

export interface CwosPackageHeader {
  format: typeof CWOS_PACKAGE_FORMAT_ID;
  formatVersion: number;
  minAppVersion: string;
  exportedAt: string;
  orgId: string;
  orgName: string;
  exportedByAccountId: string;
  projectCount: number;
  projectIds: string[];
  cipher: 'aes-256-gcm';
  compression: 'gzip';
  keyDerivation: 'hkdf-sha256-org-authorized';
  saltB64: string;
  ivB64: string;
  payloadSha256: string;
  manifestSummary: {
    counts: Record<string, number>;
    partialOrCompleteStatus: 'complete' | 'partial';
    excludedPhysicalBinaries: true;
    sourceUnavailableCount: number;
  };
}

export interface CwosExportedFileRef {
  id: string;
  sectionScope: string;
  isDirectory: boolean;
  name: string;
  relativePath: string;
  providerKind: string;
  availability: string;
  description: string | null;
  stage: string | null;
  progress: string | null;
  referenceNumber: string | null;
  detectedApplication: string | null;
  isExternalReference: true;
}

export interface CwosExportedNote {
  id: string;
  title: string;
  contentHtml: string;
  contentText: string;
  categoryId: string | null;
  categoryName: string | null;
  updatedAt: string | null;
  attachments: Array<{ sourceInclusionId: string; mode: string }>;
}

export interface CwosExportedTask {
  id: string;
  title: string;
  status: string;
  priority: string | null;
  startDate: string | null;
  dueDate: string | null;
  description: string | null;
  assignees: string[];
  teams: string[];
  comments: Array<{ id: string; parentCommentId: string | null; body: string; author: string; createdAt: string }>;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CwosExportedScheduleItem {
  id: string;
  itemKind: string;
  title: string;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  isAllDay: boolean;
  timezone: string | null;
  location: string | null;
  linkUrl: string | null;
  description: string | null;
  agenda: string | null;
  minutes: string | null;
  members: Array<{ name: string; role: string; rsvp: string }>;
  teams: string[];
  externalParticipants: Array<{ name: string; email: string; role: string; rsvp: string }>;
  relatedTaskIds: string[];
}

export interface CwosExportedContact {
  id: string;
  contactKind: string;
  name: string;
  projectRole: string | null;
  designation: string | null;
  company: string | null;
}

export interface CwosExportedBoard {
  id: string;
  name: string;
  description: string | null;
  itemCount: number;
  references: Array<{ targetKind: string; targetId: string; label: string }>;
}

export interface CwosExportedProject {
  id: string;
  name: string;
  lifecycle: string;
  description: string;
  aboutHtml: string;
  coverUrl: string | null;
  sectionId: string | null;
  sectionName: string | null;
  subsectionId: string | null;
  subsectionName: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  files: CwosExportedFileRef[];
  documents: CwosExportedFileRef[];
  libraryReferences: CwosExportedFileRef[];
  noteCategories: Array<{ id: string; name: string }>;
  notes: CwosExportedNote[];
  tasks: CwosExportedTask[];
  meetings: CwosExportedScheduleItem[];
  scheduleEvents: CwosExportedScheduleItem[];
  contacts: CwosExportedContact[];
  boards: CwosExportedBoard[];
  team: {
    members: Array<{ membershipId: string; name: string }>;
    access: Array<{ membershipId: string; name: string; level: string }>;
    linkedTeams: Array<{ id: string; name: string; level: string }>;
    groups: Array<{ id: string; name: string; membershipIds: string[] }>;
  };
}

export interface CwosPackagePayload {
  format: typeof CWOS_PACKAGE_FORMAT_ID;
  formatVersion: number;
  exportedAt: string;
  orgId: string;
  orgName: string;
  exportedBy: { accountId: string; displayName: string };
  sections: Array<{ id: string; name: string; sortOrder: number }>;
  subsections: Array<{ id: string; sectionId: string; parentSubsectionId?: string | null; name: string; sortOrder: number }>;
  projects: CwosExportedProject[];
  excludedSensitiveCategories: string[];
  excludedPhysicalBinaries: true;
  sourceUnavailableIds: string[];
}

export interface CwosInspectResponse {
  verified: true;
  readOnlySnapshot: true;
  header: CwosPackageHeader;
  payload: CwosPackagePayload;
  omittedUnauthorizedProjectCount: number;
}
