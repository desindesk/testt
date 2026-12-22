// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CREDIT_PRICING_POLICY,
  FIXED_DESKTOP_PACKAGE_LIMIT_BYTES,
  calculateOperationCost,
  canReserveCredits,
  computeCapacityModel,
  computeCreditBalance,
  evaluateDesktopPackageBudget,
  routeAiRequest,
  validateContentElements,
  validateOfflineAllowance,
  validateRemoteConfigSnapshot
} from '@cwos/domain';
import { CONTROL_CENTER_MODULES, ControlCenterWorkspace, DesignSystemProvider } from '@cwos/ui';

afterEach(() => {
  cleanup();
});

describe('WP05–WP10 Platform Engines, AI Credits & Control Center', () => {
  it('WP05/WP06: routes AI locally first, blocks confidential cloud leaks, checks 1.5 GB budget, and sanitizes elements', () => {
    const localDecision = routeAiRequest({
      capability: 'qa',
      isOffline: false,
      localModelReady: true,
      cloudPolicyAllowed: true,
      dataSensitivity: 'confidential',
      creditBalance: 10,
      localCostCredits: 1,
      cloudCostCredits: 5
    });
    expect(localDecision.mode).toBe('local_slm');

    const confidentialBlocked = routeAiRequest({
      capability: 'qa',
      isOffline: false,
      localModelReady: false,
      cloudPolicyAllowed: true,
      dataSensitivity: 'confidential',
      creditBalance: 100,
      localCostCredits: 1,
      cloudCostCredits: 5
    });
    expect(confidentialBlocked.mode).toBe('blocked');

    const budget = evaluateDesktopPackageBudget([
      { name: 'electron-app', bytes: 250_000_000 },
      { name: 'qwen3.5-0.8b-q4', bytes: 650_000_000 },
      { name: 'llama-runtime', bytes: 80_000_000 }
    ]);
    expect(budget.withinBudget).toBe(true);
    expect(budget.limitBytes).toBe(FIXED_DESKTOP_PACKAGE_LIMIT_BYTES);

    const safe = validateContentElements([
      { type: 'heading', content: 'Project Brief' },
      { type: 'paragraph', content: '<script>alert(1)</script>' },
      { type: 'unknown_exec', content: 'bad' }
    ]);
    expect(safe).toEqual([{ type: 'heading', content: 'Project Brief' }]);
  });

  it('WP07: enforces zero non-AI credit charge, atomic balance, and signed offline allowance tamper checks', () => {
    expect(calculateOperationCost(DEFAULT_CREDIT_PRICING_POLICY, 'non_ai_core', 100)).toBe(0);
    expect(calculateOperationCost(DEFAULT_CREDIT_PRICING_POLICY, 'local_text', 3)).toBe(3);

    const ledger = [
      {
        id: 'e1',
        accountId: 'a1',
        orgId: 'o1',
        kind: 'monthly_allocation' as const,
        delta: 50,
        policyVersion: '2026.12.1',
        operationId: 'op1',
        createdAt: '2026-12-21T00:00:00.000Z'
      },
      {
        id: 'e2',
        accountId: 'a1',
        orgId: 'o1',
        kind: 'settlement' as const,
        delta: -45,
        policyVersion: '2026.12.1',
        operationId: 'op2',
        createdAt: '2026-12-21T01:00:00.000Z'
      }
    ];
    expect(computeCreditBalance(ledger)).toBe(5);
    expect(canReserveCredits(ledger, 5)).toBe(true);
    expect(canReserveCredits(ledger, 6)).toBe(false);

    const allowance = {
      allowanceId: 'al-1',
      accountId: 'a1',
      orgId: 'o1',
      deviceId: 'dev-1',
      allocatedCredits: 20,
      policyVersion: '2026.12.1',
      issuedAt: '2026-12-21T00:00:00.000Z',
      expiresAt: '2026-12-28T00:00:00.000Z',
      signature: 'valid-sig'
    };
    const ok = validateOfflineAllowance(allowance, {
      accountId: 'a1',
      orgId: 'o1',
      deviceId: 'dev-1',
      nowIso: '2026-12-22T00:00:00.000Z',
      verifySignature: (_p, sig) => sig === 'valid-sig'
    });
    expect(ok.valid).toBe(true);

    const clockTamper = validateOfflineAllowance(allowance, {
      accountId: 'a1',
      orgId: 'o1',
      deviceId: 'dev-1',
      nowIso: '2026-12-21T12:00:00.000Z',
      lastKnownGoodTimeIso: '2026-12-22T00:00:00.000Z',
      verifySignature: (_p, sig) => sig === 'valid-sig'
    });
    expect(clockTamper.valid).toBe(false);
  });

  it('WP08/WP09/WP10: renders 21-module Ant Design Control Center with MFA gate, remote config check, and 100k capacity model', () => {
    expect(CONTROL_CENTER_MODULES).toHaveLength(21);

    const { rerender } = render(
      <DesignSystemProvider appearance="light">
        <ControlCenterWorkspace
          staffRole="platform_owner"
          staffEmail="founder@cwos.internal"
          mfaVerified={false}
          metrics={{
            registeredAccounts: null,
            activeOrganisations: null,
            activeSeats: null,
            aiCreditsConsumed: null,
            apiHealth: 'healthy'
          }}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('control-center-mfa-required')).toBeTruthy();

    rerender(
      <DesignSystemProvider appearance="light">
        <ControlCenterWorkspace
          staffRole="platform_owner"
          staffEmail="founder@cwos.internal"
          mfaVerified={true}
          metrics={{
            registeredAccounts: 100000,
            activeOrganisations: 1200,
            activeSeats: 25000,
            aiCreditsConsumed: 500000,
            apiHealth: 'healthy'
          }}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('cwos-control-center')).toBeTruthy();

    const cfg = validateRemoteConfigSnapshot(
      {
        version: '1.0.0',
        effectiveAt: '2026-12-21T00:00:00.000Z',
        expiresAt: '2026-12-31T00:00:00.000Z',
        minSupportedDesktopVersion: '0.1.0',
        cloudAiEnabled: false,
        offlineMaxDays: 14,
        featureFlags: { localSlm: true },
        signature: 'sig'
      },
      '2026-12-22T00:00:00.000Z',
      (_p, s) => s === 'sig'
    );
    expect(cfg.valid).toBe(true);

    const cap = computeCapacityModel({
      registeredUsers: 100_000,
      dauRatio: 0.25,
      peakConcurrentRatioOfDau: 0.1,
      requestsPerConcurrentUserPerMinute: 6,
      stressMultiplier: 2
    });
    expect(cap).toEqual({
      registeredUsers: 100_000,
      dau: 25_000,
      peakConcurrentUsers: 2_500,
      baselineRps: 250,
      stressTargetRps: 500
    });
  });
});
