import { BillingBand, LIFECYCLE_CONSTANTS, OrganisationLifecycle } from '../types';

export interface BillingBandEvaluation {
  activeMemberCount: number;
  band: BillingBand;
  requiresContactUs: boolean;
  selfServiceEligible: boolean;
  additionalMembersAbove20: number;
}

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
