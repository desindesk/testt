/**
 * WP09 & WP10 — Versioned Remote Configuration & 100,000-User Capacity Model
 */

export interface RemoteConfigPolicySnapshot {
  version: string;
  effectiveAt: string;
  expiresAt: string;
  minSupportedDesktopVersion: string;
  cloudAiEnabled: boolean;
  offlineMaxDays: number;
  featureFlags: Record<string, boolean>;
  signature: string;
}

export function validateRemoteConfigSnapshot(
  snapshot: RemoteConfigPolicySnapshot,
  nowIso: string,
  verifySignature: (payload: string, signature: string) => boolean
): { valid: boolean; reason?: string } {
  if (snapshot.offlineMaxDays > 14 || snapshot.offlineMaxDays < 0) {
    return { valid: false, reason: 'Offline lease cannot exceed 14 days.' };
  }
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(nowMs) || nowMs > Date.parse(snapshot.expiresAt)) {
    return { valid: false, reason: 'Remote configuration policy snapshot has expired.' };
  }
  const canonical = JSON.stringify({
    version: snapshot.version,
    effectiveAt: snapshot.effectiveAt,
    expiresAt: snapshot.expiresAt,
    minSupportedDesktopVersion: snapshot.minSupportedDesktopVersion,
    cloudAiEnabled: snapshot.cloudAiEnabled,
    offlineMaxDays: snapshot.offlineMaxDays,
    featureFlags: snapshot.featureFlags
  });
  if (!verifySignature(canonical, snapshot.signature)) {
    return { valid: false, reason: 'Remote configuration signature verification failed.' };
  }
  return { valid: true };
}

export interface CapacityModelInput {
  registeredUsers: number;
  dauRatio: number;
  peakConcurrentRatioOfDau: number;
  requestsPerConcurrentUserPerMinute: number;
  stressMultiplier: number;
}

export function computeCapacityModel(input: CapacityModelInput) {
  const dau = Math.round(input.registeredUsers * input.dauRatio);
  const peakConcurrentUsers = Math.round(dau * input.peakConcurrentRatioOfDau);
  const baselineRps = Math.round((peakConcurrentUsers * input.requestsPerConcurrentUserPerMinute) / 60);
  const stressTargetRps = Math.round(baselineRps * input.stressMultiplier);
  return {
    registeredUsers: input.registeredUsers,
    dau,
    peakConcurrentUsers,
    baselineRps,
    stressTargetRps
  };
}
