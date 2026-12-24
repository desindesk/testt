import { BillingBand, LIFECYCLE_CONSTANTS, OrganisationLifecycle } from '../types';

export interface BillingBandEvaluation {
  activeMemberCount: number;
  band: BillingBand;
  requiresContactUs: boolean;
  selfServiceEligible: boolean;
  additionalMembersAbove20: number;
}

export const BILLING_BAND_NAMES: Record<BillingBand, string> = {
  band_1: '1 Member', band_5: 'Up to 5 Members', band_10: 'Up to 10 Members', band_20: 'Up to 20 Members', band_21_50: '21 to 50 Members', contact_us_51_plus: 'More than 50 Members'
};

/**
 * Evaluates commercial Member band per Product §3A.4 and accepted PROD-BILL-50 ruling:
 * - Bands: 1, up to 5, up to 10, up to 20, 21-50 additional-Member self-service, 51+ Contact us.
 * - Never invents currency pricing or blocks invitation creation.
 */
export function evaluateBillingBand(activeMemberCount: number): BillingBandEvaluation {
  const count = Math.max(0, Math.floor(activeMemberCount));

  if (count <= 1) {
    return {
      activeMemberCount: count,
      band: 'band_1',
      requiresContactUs: false,
      selfServiceEligible: true,
      additionalMembersAbove20: 0
    };
  }
  if (count <= 5) {
    return {
      activeMemberCount: count,
      band: 'band_5',
      requiresContactUs: false,
      selfServiceEligible: true,
      additionalMembersAbove20: 0
    };
  }
  if (count <= 10) {
    return {
      activeMemberCount: count,
      band: 'band_10',
      requiresContactUs: false,
      selfServiceEligible: true,
      additionalMembersAbove20: 0
    };
  }
  if (count <= 20) {
    return {
      activeMemberCount: count,
      band: 'band_20',
      requiresContactUs: false,
      selfServiceEligible: true,
      additionalMembersAbove20: 0
    };
  }
  if (count <= LIFECYCLE_CONSTANTS.SELF_SERVICE_MAX_MEMBERS) {
    return {
      activeMemberCount: count,
      band: 'band_21_50',
      requiresContactUs: false,
      selfServiceEligible: true,
      additionalMembersAbove20: count - 20
    };
  }

  return {
    activeMemberCount: count,
    band: 'contact_us_51_plus',
    requiresContactUs: true,
    selfServiceEligible: false,
    additionalMembersAbove20: count - 20
  };
}

/**
 * Immediate transition to Restricted upon trial/paid expiry with zero grace period (Product §3A.5).
 */
export function evaluateEntitlementLifecycle(params: {
  currentLifecycle: OrganisationLifecycle;
  entitlementVerifiedThroughIso: string | null;
  nowMs: number;
}): OrganisationLifecycle {
  const { currentLifecycle, entitlementVerifiedThroughIso, nowMs } = params;

  if (currentLifecycle === 'pending_deletion' || currentLifecycle === 'deleted') {
    return currentLifecycle;
  }

  if (!entitlementVerifiedThroughIso) {
    return 'restricted';
  }

  const endMs = Date.parse(entitlementVerifiedThroughIso);
  if (!Number.isFinite(endMs) || nowMs > endMs) {
    return 'restricted';
  }

  return 'active';
}

/**
 * Subscribing before trial ends preserves remaining trial days (Product §3A.4).
 */
export function computePaidTermEffectiveStart(nowIso: string, trialEndsAtIso: string | null): string {
  if (!trialEndsAtIso) {
    return nowIso;
  }
  const nowMs = Date.parse(nowIso);
  const trialEndMs = Date.parse(trialEndsAtIso);
  return trialEndMs > nowMs ? trialEndsAtIso : nowIso;
}

/**
 * Early renewal preserves the current already-paid period (Product §3A.4).
 */
export function computeEarlyRenewalEffectiveStart(
  nowIso: string,
  currentPeriodEndIso: string | null
): string {
  if (!currentPeriodEndIso) return nowIso;
  return Date.parse(currentPeriodEndIso) > Date.parse(nowIso) ? currentPeriodEndIso : nowIso;
}

/**
 * Downward billed-seat reductions take effect at the next billing cycle (monthly) or renewal (annual),
 * never automatically refunding or conflating active count with billed quantity.
 */
export function evaluateDownwardSeatEffectiveDate(
  billingCycle: 'monthly' | 'annual',
  currentPeriodEndIso: string
): { effectiveAtIso: string; immediateRefund: false; cycle: 'monthly' | 'annual' } {
  return {
    effectiveAtIso: currentPeriodEndIso,
    immediateRefund: false,
    cycle: billingCycle
  };
}

/**
 * SEC-OFF-01: Offline entitlement lease is bounded by BOTH:
 * - 14 days from last successful online verification
 * - last verified subscription entitlement end
 */
export function computeOfflineEntitlementLeaseCap(
  lastOnlineVerifiedIso: string,
  entitlementVerifiedThroughIso: string | null
): string {
  const fourteenDaysMs = Date.parse(lastOnlineVerifiedIso) + 14 * 24 * 60 * 60 * 1000;
  if (!entitlementVerifiedThroughIso) {
    return lastOnlineVerifiedIso;
  }
  const entEndMs = Date.parse(entitlementVerifiedThroughIso);
  return new Date(Math.min(fourteenDaysMs, entEndMs)).toISOString();
}

export interface TrialNoticeScheduleEntry {
  daysBeforeExpiry: number;
  scheduledForIso: string;
}

/**
 * Computes mandatory Owner/Admin trial warning schedule using the accepted 14, 7, 3, 1, and 0
 * days-before-expiry cadence (Product §3A.4; Phase 01 §16).
 */
export function computeTrialNoticeSchedule(trialEndsAtIso: string): TrialNoticeScheduleEntry[] {
  const trialEndMs = Date.parse(trialEndsAtIso);
  if (!Number.isFinite(trialEndMs)) {
    throw new Error(`Invalid trialEndsAtIso timestamp: ${trialEndsAtIso}`);
  }
  return LIFECYCLE_CONSTANTS.EXPIRY_WARNING_CADENCE_DAYS.map((daysBefore) => ({
    daysBeforeExpiry: daysBefore,
    scheduledForIso: new Date(trialEndMs - daysBefore * 24 * 60 * 60 * 1000).toISOString()
  }));
}

export interface OwnerExpiryReminderEvaluation {
  orgId: string;
  accountId: string;
  expiresAtIso: string;
  daysRemaining: number;
  milestoneDays: number;
  dismissalKey: string;
  isExpired: boolean;
  isTrial: boolean;
}

/**
 * Evaluates whether the compact Owner-only in-app subscription/trial expiry reminder popup
 * should display right now.
 * - Strictly Owners only (Primary Owner and Co-Owners). Admins and ordinary Members ALWAYS get null.
 * - Uses authoritative expiry milestones (14, 7, 3, 1, 0 days before expiry).
 * - Returns null when outside the 14-day window, renewed beyond 14 days, pending deletion/deleted,
 *   or already dismissed for the current (orgId, expiresAtIso, accountId, milestoneDays) key.
 */
export function evaluateOwnerExpiryReminder(params: {
  role: 'owner' | 'admin' | 'member';
  orgId: string;
  accountId: string;
  orgLifecycle: OrganisationLifecycle;
  expiresAtIso: string | null | undefined;
  isTrial?: boolean;
  nowMs?: number;
  dismissedKeys?: ReadonlySet<string> | readonly string[];
}): OwnerExpiryReminderEvaluation | null {
  const {
    role,
    orgId,
    accountId,
    orgLifecycle,
    expiresAtIso,
    isTrial = false,
    nowMs = Date.now(),
    dismissedKeys
  } = params;

  if (role !== 'owner') return null;
  if (orgLifecycle === 'pending_deletion' || orgLifecycle === 'deleted') return null;
  if (!expiresAtIso) return null;

  const endMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(endMs)) return null;

  const DAY_MS = 24 * 60 * 60 * 1000;
  const remainingMs = endMs - nowMs;
  const daysRemaining = remainingMs <= 0 ? 0 : Math.ceil(remainingMs / DAY_MS);

  // Only trigger inside the accepted 14-day warning window (14, 7, 3, 1, 0)
  if (daysRemaining > 14) return null;

  // Determine the lowest applicable milestone bucket (14 -> 7 -> 3 -> 1 -> 0)
  const sortedAsc = [...LIFECYCLE_CONSTANTS.EXPIRY_WARNING_CADENCE_DAYS].sort((a, b) => a - b);
  let milestoneDays = 14;
  for (const m of sortedAsc) {
    if (daysRemaining <= m) {
      milestoneDays = m;
      break;
    }
  }

  const dismissalKey = `cwos:expiry-reminder:${orgId}:${accountId}:${expiresAtIso.slice(0, 10)}:${milestoneDays}`;
  if (dismissedKeys) {
    const isDismissed = Array.isArray(dismissedKeys)
      ? dismissedKeys.includes(dismissalKey)
      : (dismissedKeys as ReadonlySet<string>).has(dismissalKey);
    if (isDismissed) return null;
  }

  return {
    orgId,
    accountId,
    expiresAtIso,
    daysRemaining,
    milestoneDays,
    dismissalKey,
    isExpired: remainingMs <= 0 || orgLifecycle === 'restricted',
    isTrial
  };
}
