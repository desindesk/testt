import { describe, expect, it } from 'vitest';
import {
  LIFECYCLE_CONSTANTS,
  computeTrialNoticeSchedule,
  extractProjectIdFromDeepLink,
  resolveAuthoritativeWorkspaceDestination,
  sanitizeProtectedDeepLinkPath
} from '@cwos/domain';

describe('Phase 01 Domain: Pre-Home Deep Links, Routing & Trial Schedules', () => {
  it('sanitizes protected deep-link paths and blocks open redirects or traversal', () => {
    expect(sanitizeProtectedDeepLinkPath('https://evil.example/phish')).toBeNull();
    expect(sanitizeProtectedDeepLinkPath('//evil.example/projects')).toBeNull();
    expect(sanitizeProtectedDeepLinkPath('javascript:alert(1)')).toBeNull();
    expect(sanitizeProtectedDeepLinkPath('/projects/../../secret')).toBeNull();
    expect(sanitizeProtectedDeepLinkPath('/unknown-admin-route')).toBeNull();

    const pid = '44444444-4444-4444-8444-444444444441';
    expect(sanitizeProtectedDeepLinkPath(`/projects/${pid}/work-space`)).toBe(
      `/projects/${pid}/work-space`
    );
    expect(extractProjectIdFromDeepLink(`/projects/${pid}/overview`)).toBe(pid);
    expect(sanitizeProtectedDeepLinkPath('/home')).toBe('/home');
  });

  it('resolves authoritative post-auth workspace destinations cleanly', () => {
    expect(
      resolveAuthoritativeWorkspaceDestination({
        emailVerified: false,
        activeMembership: null
      })
    ).toBe('verification_required');

    expect(
      resolveAuthoritativeWorkspaceDestination({
        emailVerified: true,
        activeMembership: null
      })
    ).toBe('no_active_org');

    expect(
      resolveAuthoritativeWorkspaceDestination({
        emailVerified: true,
        activeMembership: { orgLifecycle: 'deleted', role: 'owner', isPrimaryOwner: true }
      })
    ).toBe('no_active_org');

    expect(
      resolveAuthoritativeWorkspaceDestination({
        emailVerified: true,
        activeMembership: { orgLifecycle: 'pending_deletion', role: 'owner', isPrimaryOwner: true }
      })
    ).toBe('org_pending_deletion_recovery');

    expect(
      resolveAuthoritativeWorkspaceDestination({
        emailVerified: true,
        activeMembership: { orgLifecycle: 'pending_deletion', role: 'admin', isPrimaryOwner: false }
      })
    ).toBe('org_pending_deletion_blocked');

    expect(
      resolveAuthoritativeWorkspaceDestination({
        emailVerified: true,
        activeMembership: { orgLifecycle: 'restricted', role: 'member', isPrimaryOwner: false }
      })
    ).toBe('workspace_restricted');

    expect(
      resolveAuthoritativeWorkspaceDestination({
        emailVerified: true,
        activeMembership: { orgLifecycle: 'active', role: 'member', isPrimaryOwner: false },
        sanitizedDeepLink: '/projects/44444444-4444-4444-8444-444444444441/work-space',
        deepLinkAuthorized: false
      })
    ).toBe('deep_link_unavailable');
  });

  it('builds exact 14/7/3/1/0 day trial warning schedule entries', () => {
    const endIso = '2027-01-07T00:00:00.000Z';
    const entries = computeTrialNoticeSchedule(endIso);
    expect(entries.map((e) => e.daysBeforeExpiry)).toEqual([
      ...LIFECYCLE_CONSTANTS.EXPIRY_WARNING_CADENCE_DAYS
    ]);
    expect(entries[0]?.scheduledForIso).toBe('2026-12-24T00:00:00.000Z');
    expect(entries[4]?.scheduledForIso).toBe(endIso);
  });
});
