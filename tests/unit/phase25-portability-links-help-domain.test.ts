import { describe, expect, it } from 'vitest';
import {
  MVP_HELP_GUIDES,
  buildExportManifest,
  buildStableProductDeepLink,
  evaluateDeepLinkAccess,
  evaluateExportDownloadAuthorization,
  evaluateExportRequestAuthority,
  parseAndValidateProductDeepLink,
  searchHelpGuides
} from '@cwos/domain';

describe('Phase 25 — Data Portability, Secure Deep Links & Help domain rules', () => {
  it('enforces Project, Organisation, Restricted, Pending-Deletion, and Personal export authority', () => {
    // Project: Full Access allowed; View/Edit rejected
    expect(
      evaluateExportRequestAuthority({
        scope: 'project',
        actorAccountId: 'u-1',
        orgLifecycle: 'active',
        orgRole: 'member',
        projectAccess: 'full'
      }).allowed
    ).toBe(true);
    expect(
      evaluateExportRequestAuthority({
        scope: 'project',
        actorAccountId: 'u-1',
        orgLifecycle: 'active',
        orgRole: 'member',
        projectAccess: 'edit'
      }).allowed
    ).toBe(false);

    // Organisation: Owner/Admin allowed (including Restricted); ordinary Member rejected
    expect(
      evaluateExportRequestAuthority({
        scope: 'organisation',
        actorAccountId: 'u-admin',
        orgLifecycle: 'restricted',
        orgRole: 'admin'
      }).allowed
    ).toBe(true);
    expect(
      evaluateExportRequestAuthority({
        scope: 'organisation',
        actorAccountId: 'u-member',
        orgLifecycle: 'active',
        orgRole: 'member'
      }).allowed
    ).toBe(false);

    // Pending deletion: ONLY Primary Owner allowed
    expect(
      evaluateExportRequestAuthority({
        scope: 'organisation',
        actorAccountId: 'u-owner',
        orgLifecycle: 'pending_deletion',
        orgRole: 'owner',
        isPrimaryOwner: true
      }).allowed
    ).toBe(true);
    expect(
      evaluateExportRequestAuthority({
        scope: 'organisation',
        actorAccountId: 'u-admin',
        orgLifecycle: 'pending_deletion',
        orgRole: 'admin',
        isPrimaryOwner: false
      }).allowed
    ).toBe(false);

    // Personal: Account holder only (Admin cannot export another user)
    expect(
      evaluateExportRequestAuthority({
        scope: 'personal',
        actorAccountId: 'u-1',
        targetAccountId: 'u-1',
        orgLifecycle: 'active',
        orgRole: 'member'
      }).allowed
    ).toBe(true);
    expect(
      evaluateExportRequestAuthority({
        scope: 'personal',
        actorAccountId: 'u-admin',
        targetAccountId: 'u-1',
        orgLifecycle: 'active',
        orgRole: 'admin'
      }).allowed
    ).toBe(false);
  });

  it('builds Technical §27.2 export manifests excluding binaries/secrets and disclosing partial coverage', () => {
    const manifest = buildExportManifest({
      scope: 'project',
      principalAccountId: 'u-1',
      createdAtIso: '2026-11-18T10:00:00.000Z',
      counts: { tasks: 12, notes: 4, meetings: 2 },
      sourceReferenceCount: 7,
      permissionOmissionsCount: 1,
      sourceUnavailableCount: 0,
      redactionsCount: 2
    });
    expect(manifest.excluded_physical_binaries).toBe(true);
    expect(manifest.excluded_secrets_and_credentials).toBe(true);
    expect(manifest.partial_or_complete_status).toBe('partial');
    expect(manifest.native_record_types).toEqual(['meetings', 'notes', 'tasks']);
  });

  it('blocks export downloads for wrong accounts, revoked authority, interrupted jobs, or expired packages', () => {
    const base = {
      requestingAccountId: 'u-1',
      packageOwnerAccountId: 'u-1',
      packageStatus: 'ready' as const,
      expiresAtIso: '2026-11-18T12:00:00.000Z',
      nowIso: '2026-11-18T11:00:00.000Z',
      currentAuthorityStillValid: true
    };
    expect(evaluateExportDownloadAuthorization(base).allowed).toBe(true);
    expect(evaluateExportDownloadAuthorization({ ...base, requestingAccountId: 'u-2' }).allowed).toBe(false);
    expect(evaluateExportDownloadAuthorization({ ...base, currentAuthorityStillValid: false }).allowed).toBe(false);
    expect(evaluateExportDownloadAuthorization({ ...base, packageStatus: 'interrupted' }).allowed).toBe(false);
    expect(
      evaluateExportDownloadAuthorization({ ...base, nowIso: '2026-11-18T13:00:00.000Z' }).allowed
    ).toBe(false);
  });

  it('builds and validates allowlisted web/Electron deep links while blocking unsafe paths and title disclosure', () => {
    const link = buildStableProductDeepLink({
      orgId: 'org_1234',
      targetKind: 'project',
      recordId: 'proj_5678'
    });
    expect(link).toBe('/app/orgs/org_1234/projects/proj_5678');

    expect(parseAndValidateProductDeepLink(`cwos://${link.slice(1)}`).valid).toBe(true);
    expect(parseAndValidateProductDeepLink('cwos://exec/calc.exe').valid).toBe(false);
    expect(parseAndValidateProductDeepLink('/app/orgs/org_1234/../../etc/passwd').valid).toBe(false);
    expect(parseAndValidateProductDeepLink('javascript:alert(1)').valid).toBe(false);

    const signedOut = evaluateDeepLinkAccess({
      authenticated: false,
      targetExists: true,
      targetTrashed: false,
      actorHasTargetAccess: false,
      normalizedPath: link
    });
    expect(signedOut.outcome).toBe('require_auth');
    expect(signedOut.discloseTitle).toBe(false);

    const denied = evaluateDeepLinkAccess({
      authenticated: true,
      targetExists: true,
      targetTrashed: true,
      actorHasTargetAccess: true,
      normalizedPath: link
    });
    expect(denied.outcome).toBe('neutral_unavailable');
    expect(denied.discloseTitle).toBe(false);
  });

  it('provides accurate deterministic Help & Guides without advertising deferred features', () => {
    const allText = MVP_HELP_GUIDES.map((g) => `${g.title} ${g.summary}`).join(' ').toLowerCase();
    expect(allText).not.toContain('catch me up');
    expect(allText).not.toContain('what changed');

    const publicGuides = searchHelpGuides('quick start', { publicOnly: true });
    expect(publicGuides.length).toBe(2);
    expect(publicGuides.every((g) => g.publicSignedOutVisible)).toBe(true);
  });
});
