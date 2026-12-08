import { AccountId, DeviceId, LeaseId, MembershipId, OrganisationId } from '../identities';
import { LIFECYCLE_CONSTANTS, OrganisationLifecycle } from '../types';

export interface OfflineWorkspaceLease {
  leaseId: LeaseId;
  accountId: AccountId;
  orgId: OrganisationId;
  membershipId: MembershipId;
  activationGeneration: number;
  deviceId: DeviceId;
  issuedAt: string;
  expiresAt: string;
  entitlementExpiresAt: string;
  authorizationEpoch: number;
  signatureKeyId: string;
  signature?: string;
}

export interface OfflineLeaseEvaluationInput {
  lease: OfflineWorkspaceLease | null;
  nowMs: number;
  lastObservedMonotonicMs: number;
  expectedAccountId: AccountId;
  expectedOrgId: OrganisationId;
  expectedActivationGeneration: number;
  orgLifecycle: OrganisationLifecycle;
  knownRevoked: boolean;
}

export type OfflineLeaseStatus =
  | { valid: true; effectiveExpiryMs: number; remainingMs: number }
  | {
      valid: false;
      reason:
        | 'NO_LEASE'
        | 'ACCOUNT_OR_ORG_MISMATCH'
        | 'KNOWN_REVOKED'
        | 'ACTIVATION_GENERATION_MISMATCH'
        | 'ORG_PENDING_DELETION_OR_DELETED'
        | 'CLOCK_ROLLBACK_DETECTED'
        | 'OFFLINE_LEASE_EXPIRED'
        | 'ENTITLEMENT_EXPIRED';
      requiresQuarantineLock: boolean;
    };

const CLOCK_ROLLBACK_TOLERANCE_MS = 60_000;

export function computeOfflineLeaseExpiryIso(issuedAtMs: number, entitlementExpiresAtIso: string): string {
  const ttlMs = LIFECYCLE_CONSTANTS.OFFLINE_LEASE_TTL_DAYS * 24 * 60 * 60 * 1000;
  const maxByTtl = issuedAtMs + ttlMs;
  const maxByEntitlement = Date.parse(entitlementExpiresAtIso);
  const effective = Number.isFinite(maxByEntitlement) ? Math.min(maxByTtl, maxByEntitlement) : maxByTtl;
  return new Date(effective).toISOString();
}

/**
 * Evaluates SEC-OFF-01 offline workspace lease:
 * - 14 days from last successfully verified online authorisation
 * - Never exceeds last verified subscription entitlement end
 * - Immediate lock on known revocation, generation mismatch, or clock rollback
 */
export function evaluateOfflineLease(input: OfflineLeaseEvaluationInput): OfflineLeaseStatus {
  const {
    lease,
    nowMs,
    lastObservedMonotonicMs,
    expectedAccountId,
    expectedOrgId,
    expectedActivationGeneration,
    orgLifecycle,
    knownRevoked
  } = input;

  if (!lease) {
    return { valid: false, reason: 'NO_LEASE', requiresQuarantineLock: true };
  }

  if (lease.accountId !== expectedAccountId || lease.orgId !== expectedOrgId) {
    return { valid: false, reason: 'ACCOUNT_OR_ORG_MISMATCH', requiresQuarantineLock: true };
  }

  if (knownRevoked) {
    return { valid: false, reason: 'KNOWN_REVOKED', requiresQuarantineLock: true };
  }

  if (lease.activationGeneration !== expectedActivationGeneration) {
    return { valid: false, reason: 'ACTIVATION_GENERATION_MISMATCH', requiresQuarantineLock: true };
  }

  if (orgLifecycle === 'pending_deletion' || orgLifecycle === 'deleted') {
    return {
      valid: false,
      reason: 'ORG_PENDING_DELETION_OR_DELETED',
      requiresQuarantineLock: true
    };
  }

  if (nowMs + CLOCK_ROLLBACK_TOLERANCE_MS < lastObservedMonotonicMs) {
    return { valid: false, reason: 'CLOCK_ROLLBACK_DETECTED', requiresQuarantineLock: true };
  }

  const leaseExpiresMs = Date.parse(lease.expiresAt);
  const entitlementExpiresMs = Date.parse(lease.entitlementExpiresAt);

  if (!Number.isFinite(entitlementExpiresMs) || nowMs > entitlementExpiresMs) {
    return { valid: false, reason: 'ENTITLEMENT_EXPIRED', requiresQuarantineLock: true };
  }

  const ttlCeilingMs =
    Date.parse(lease.issuedAt) + LIFECYCLE_CONSTANTS.OFFLINE_LEASE_TTL_DAYS * 24 * 60 * 60 * 1000;
  const effectiveExpiryMs = Math.min(leaseExpiresMs, entitlementExpiresMs, ttlCeilingMs);

  if (!Number.isFinite(effectiveExpiryMs) || nowMs > effectiveExpiryMs) {
    return { valid: false, reason: 'OFFLINE_LEASE_EXPIRED', requiresQuarantineLock: true };
  }

  return {
    valid: true,
    effectiveExpiryMs,
    remainingMs: Math.max(0, effectiveExpiryMs - nowMs)
  };
}
