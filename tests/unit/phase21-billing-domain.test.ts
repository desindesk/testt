import { describe, expect, it } from 'vitest';
import {
  computeEarlyRenewalEffectiveStart,
  computeOfflineEntitlementLeaseCap,
  computePaidTermEffectiveStart,
  evaluateBillingBand,
  evaluateDownwardSeatEffectiveDate,
  evaluateEntitlementLifecycle
} from '@cwos/domain';

describe('Phase 21 Domain — Subscription, Active-Seat Bands, Renewal, Expiry & Offline Cap', () => {
  it('evaluates all accepted active-Member pricing bands including 20->21 and 50->51 (PROD-BILL-50)', () => {
    expect(evaluateBillingBand(1).band).toBe('band_1');
    expect(evaluateBillingBand(5).band).toBe('band_5');
    expect(evaluateBillingBand(10).band).toBe('band_10');
    expect(evaluateBillingBand(20).band).toBe('band_20');

    const b21 = evaluateBillingBand(21);
    expect(b21.band).toBe('band_21_50');
    expect(b21.additionalMembersAbove20).toBe(1);
    expect(b21.selfServiceEligible).toBe(true);

    const b50 = evaluateBillingBand(50);
    expect(b50.band).toBe('band_21_50');
    expect(b50.selfServiceEligible).toBe(true);

    const b51 = evaluateBillingBand(51);
    expect(b51.band).toBe('contact_us_51_plus');
    expect(b51.requiresContactUs).toBe(true);
    expect(b51.selfServiceEligible).toBe(false);
  });

  it('preserves remaining trial days on early purchase and remaining paid term on early renewal', () => {
    expect(
      computePaidTermEffectiveStart('2026-12-11T00:00:00.000Z', '2026-12-25T00:00:00.000Z')
    ).toBe('2026-12-25T00:00:00.000Z');

    expect(
      computeEarlyRenewalEffectiveStart('2026-12-11T00:00:00.000Z', '2027-01-10T00:00:00.000Z')
    ).toBe('2027-01-10T00:00:00.000Z');
  });

  it('transitions immediately to Restricted at expiry with zero grace period and never overrides pending_deletion', () => {
    const end = '2026-12-11T12:00:00.000Z';
    expect(
      evaluateEntitlementLifecycle({
        currentLifecycle: 'active',
        entitlementVerifiedThroughIso: end,
        nowMs: Date.parse('2026-12-11T12:00:01.000Z')
      })
    ).toBe('restricted');

    expect(
      evaluateEntitlementLifecycle({
        currentLifecycle: 'pending_deletion',
        entitlementVerifiedThroughIso: '2027-01-01T00:00:00.000Z',
        nowMs: Date.parse('2026-12-11T12:00:00.000Z')
      })
    ).toBe('pending_deletion');
  });

  it('schedules downward seat reductions for period end without automatic refunds and caps offline lease per SEC-OFF-01', () => {
    const down = evaluateDownwardSeatEffectiveDate('annual', '2027-06-01T00:00:00.000Z');
    expect(down.effectiveAtIso).toBe('2027-06-01T00:00:00.000Z');
    expect(down.immediateRefund).toBe(false);

    // Entitlement ends in 3 days (< 14 days) -> capped at entitlement end
    expect(
      computeOfflineEntitlementLeaseCap('2026-12-11T00:00:00.000Z', '2026-12-14T00:00:00.000Z')
    ).toBe('2026-12-14T00:00:00.000Z');

    // Entitlement ends in 60 days (> 14 days) -> capped at 14 days
    expect(
      computeOfflineEntitlementLeaseCap('2026-12-11T00:00:00.000Z', '2027-02-10T00:00:00.000Z')
    ).toBe('2026-12-25T00:00:00.000Z');
  });
});
