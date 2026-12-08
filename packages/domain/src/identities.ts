export type Brand<T, Name extends string> = T & { readonly __brand: Name };

export type AccountId = Brand<string, 'AccountId'>;
export type AuthIdentityId = Brand<string, 'AuthIdentityId'>;
export type SessionId = Brand<string, 'SessionId'>;
export type OrganisationId = Brand<string, 'OrganisationId'>;
export type MembershipId = Brand<string, 'MembershipId'>;
export type ProjectId = Brand<string, 'ProjectId'>;
export type ProjectSectionId = Brand<string, 'ProjectSectionId'>;
export type ProjectSubsectionId = Brand<string, 'ProjectSubsectionId'>;
export type OrgTeamId = Brand<string, 'OrgTeamId'>;
export type ProjectGroupId = Brand<string, 'ProjectGroupId'>;
export type ProjectNoteId = Brand<string, 'ProjectNoteId'>;
export type ContentRevisionId = Brand<string, 'ContentRevisionId'>;
export type TaskId = Brand<string, 'TaskId'>;
export type ScheduledItemId = Brand<string, 'ScheduledItemId'>;
export type ReminderId = Brand<string, 'ReminderId'>;
export type NotificationId = Brand<string, 'NotificationId'>;
export type PersonContactId = Brand<string, 'PersonContactId'>;
export type CompanyContactId = Brand<string, 'CompanyContactId'>;
export type BoardId = Brand<string, 'BoardId'>;
export type BoardSectionId = Brand<string, 'BoardSectionId'>;
export type BoardPlacementId = Brand<string, 'BoardPlacementId'>;
export type PinId = Brand<string, 'PinId'>;
export type SourceConnectionId = Brand<string, 'SourceConnectionId'>;
export type PhysicalSourceIdentityId = Brand<string, 'PhysicalSourceIdentityId'>;
export type SourceInclusionId = Brand<string, 'SourceInclusionId'>;
export type SectionFileContextId = Brand<string, 'SectionFileContextId'>;
export type DeviceId = Brand<string, 'DeviceId'>;
export type OperationId = Brand<string, 'OperationId'>;
export type LeaseId = Brand<string, 'LeaseId'>;
export type ExportJobId = Brand<string, 'ExportJobId'>;
export type AuditEventId = Brand<string, 'AuditEventId'>;
export type OutboxJobId = Brand<string, 'OutboxJobId'>;

export function asBrand<T extends Brand<string, string>>(value: string): T {
  return value as T;
}

const UUID_V4_OR_V7_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_V4_OR_V7_PATTERN.test(value);
}

/**
 * Normalises a canonical account email for uniqueness and lookup comparisons.
 * Email is NEVER a primary identity key — internal stable UUID `AccountId` is.
 */
export function normalizeCanonicalEmail(email: string): string {
  return email.trim().toLowerCase();
}
