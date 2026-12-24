/**
 * WP07 — AI Credit & Commercial Entitlement Engine
 * Deterministic integer accounting units, immutable ledger, and signed offline allowances.
 */

export type AiOperationClass =
  | 'non_ai_core'
  | 'local_text'
  | 'cloud_text'
  | 'document_page'
  | 'image_vision'
  | 'audio_minute'
  | 'video_minute'
  | 'structured_generation';

export interface CreditPricingPolicy {
  version: string;
  effectiveAt: string;
  rates: Record<AiOperationClass, number>;
}

export const DEFAULT_CREDIT_PRICING_POLICY: CreditPricingPolicy = {
  version: '2026.12.1',
  effectiveAt: '2026-12-21T00:00:00.000Z',
  rates: {
    non_ai_core: 0, // Non-AI product functionality NEVER consumes AI credits
    local_text: 1,
    cloud_text: 5,
    document_page: 2,
    image_vision: 3,
    audio_minute: 4,
    video_minute: 8,
    structured_generation: 3
  }
};

export type CreditLedgerEntryKind =
  | 'monthly_allocation'
  | 'top_up'
  | 'reservation'
  | 'settlement'
  | 'release'
  | 'refund'
  | 'adjustment'
  | 'offline_allowance_reserve'
  | 'offline_reconciliation';

export interface CreditLedgerEntry {
  id: string;
  accountId: string;
  orgId: string;
  kind: CreditLedgerEntryKind;
  /** Positive for credits added/released, negative for credits reserved/deducted */
  delta: number;
  policyVersion: string;
  operationId: string;
  createdAt: string;
}

export function computeCreditBalance(entries: readonly CreditLedgerEntry[]): number {
  return entries.reduce((sum, entry) => sum + Math.trunc(entry.delta), 0);
}

export function calculateOperationCost(
  policy: CreditPricingPolicy,
  operation: AiOperationClass,
  units = 1
): number {
  const safeUnits = Math.max(0, Math.trunc(units));
  return policy.rates[operation] * safeUnits;
}

export function canReserveCredits(
  entries: readonly CreditLedgerEntry[],
  requiredCredits: number
): boolean {
  if (requiredCredits < 0) return false;
  if (requiredCredits === 0) return true;
  return computeCreditBalance(entries) >= requiredCredits;
}

export interface OfflineCreditAllowance {
  allowanceId: string;
  accountId: string;
  orgId: string;
  deviceId: string;
  allocatedCredits: number;
  policyVersion: string;
  issuedAt: string;
  expiresAt: string;
  signature: string;
}

/**
 * Validates an offline allowance against device identity, expiry, and monotonic clock checks.
 */
export function validateOfflineAllowance(
  allowance: OfflineCreditAllowance,
  context: {
    accountId: string;
    orgId: string;
    deviceId: string;
    nowIso: string;
    lastKnownGoodTimeIso?: string;
    verifySignature: (payload: string, signature: string) => boolean;
  }
): { valid: boolean; reason?: string } {
  if (
    allowance.accountId !== context.accountId ||
    allowance.orgId !== context.orgId ||
    allowance.deviceId !== context.deviceId
  ) {
    return { valid: false, reason: 'Offline allowance does not match current account, organisation, or device.' };
  }
  const nowMs = Date.parse(context.nowIso);
  const expMs = Date.parse(allowance.expiresAt);
  const issuedMs = Date.parse(allowance.issuedAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(expMs) || nowMs > expMs) {
    return { valid: false, reason: 'Offline AI credit allowance has expired.' };
  }
  if (nowMs < issuedMs) {
    return { valid: false, reason: 'Clock rollback detected relative to allowance issuance.' };
  }
  if (context.lastKnownGoodTimeIso && nowMs < Date.parse(context.lastKnownGoodTimeIso)) {
    return { valid: false, reason: 'Clock manipulation detected relative to last known good timestamp.' };
  }
  const canonicalPayload = [
    allowance.allowanceId,
    allowance.accountId,
    allowance.orgId,
    allowance.deviceId,
    String(allowance.allocatedCredits),
    allowance.policyVersion,
    allowance.issuedAt,
    allowance.expiresAt
  ].join('|');
  if (!context.verifySignature(canonicalPayload, allowance.signature)) {
    return { valid: false, reason: 'Invalid offline allowance integrity signature.' };
  }
  return { valid: true };
}
