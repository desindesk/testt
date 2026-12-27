import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import {
  DatabaseService,
  IdentityProviderAdapter,
  VerifiedIdentityClaims,
  createConfiguredNestApp
} from '@cwos/api';
import { invokeNestHttp } from './http-harness';

class MockPhase04IdentityAdapter implements IdentityProviderAdapter {
  private readonly tokens = new Map<string, VerifiedIdentityClaims>();

  registerToken(token: string, claims: VerifiedIdentityClaims) {
    this.tokens.set(token, claims);
  }

  async verifyBearerToken(token: string): Promise<VerifiedIdentityClaims> {
    const found = this.tokens.get(token);
    if (!found) {
      throw new Error('Unauthorized mock token');
    }
    return found;
  }
}

describe('Phase 04 Backend Integration — Notifications Lifecycle, Permission-Safe Search Citations, Provider Fallback & Deep-Link ACLs', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let adapter: MockPhase04IdentityAdapter;

  beforeAll(async () => {
    adapter = new MockPhase04IdentityAdapter();
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({
      identityAdapter: adapter,
      databaseService: db,
      corsOrigin: 'http://localhost:5173'
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await db.db.exec(`
      TRUNCATE TABLE
        in_app_notifications,
        offboarding_review_flags,
        continuity_schedule_participants,
        continuity_schedule_items,
        continuity_task_assignees,
        continuity_task_records,
        ownership_recovery_requests,
        ownership_governance_requests,
        email_deliveries,
        billing_events,
        org_trial_notice_schedules,
        auth_email_verifications,
        auth_password_resets,
        auth_rate_limits,
        ai_source_consents,
        export_jobs,
        transactional_outbox,
        audit_events,
        offline_leases,
        sync_client_cursors,
        sync_change_log,
        sync_operations,
        private_boards,
        project_notes,
        source_inclusions,
        storage_connections,
        project_group_members,
        project_groups,
        project_team_members,
        project_linked_teams,
        project_direct_grants,
        team_memberships,
        org_teams,
        projects,
        project_subsections,
        project_sections,
        org_invitations,
        memberships,
        organisations,
        auth_sessions,
        auth_identities,
        accounts
      CASCADE
    `);
  });

  async function req(
    path: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) {
    return invokeNestHttp(app, path, init);
  }

  async function seedUser(params: {
    email: string;
    displayName: string | null;
    providerKind: 'google' | 'microsoft' | 'email_password';
    sub: string;
  }) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name, primary_auth_method)
       VALUES ($1, $2, now(), $3, $4)`,
      [accountId, params.email, params.displayName, params.providerKind]
    );
    await db.query(`INSERT INTO terms_acceptances (account_id, terms_version) VALUES ($1, 'draft')`, [accountId]);
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject, provider_kind, verified_provider_email, is_primary)
       VALUES ($1, 'https://mock.auth/', $2, $3, $4, true)`,
      [accountId, params.sub, params.providerKind, params.email]
    );
    const token = `tok_${crypto.randomUUID()}`;
    adapter.registerToken(token, {
      issuer: 'https://mock.auth/',
      providerSubject: params.sub,
      providerKind: params.providerKind,
      email: params.email,
      emailVerified: true,
      displayName: params.displayName ?? undefined,
      authenticatedAt: new Date()
    });
    return { accountId, token };
  }

  it('supports mark-read, mark-all-read, and clear-read strictly per member without affecting unread items or other members', async () => {
    const owner = await seedUser({
      email: 'owner.notif@atelier.test',
      displayName: 'Owner',
      providerKind: 'email_password',
      sub: 'auth0|owner-notif'
    });
    const member = await seedUser({
      email: 'member.notif@atelier.test',
      displayName: 'Member',
      providerKind: 'google',
      sub: 'google-oauth2|member-notif'
    });

    const orgRes = await req('/v1/orgs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Notif Studio' })
    });
    const org = (await orgRes.json()) as { orgId: string; membershipId: string };

    const inv = (await (
      await req(`/v1/orgs/${org.orgId}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'member.notif@atelier.test' })
      })
    ).json()) as { invitationId: string };

    const memJoin = (await (
      await req(`/v1/orgs/${org.orgId}/invitations/${inv.invitationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${member.token}` }
      })
    ).json()) as { membershipId: string };

    // Joining tells the Owner that the plan grew. This test counts only its own three notices.
    await db.query('DELETE FROM in_app_notifications WHERE org_id = $1', [org.orgId]);
    const nReadId = crypto.randomUUID();
    const nUnreadId = crypto.randomUUID();
    const nMemberUnreadId = crypto.randomUUID();

    await db.query(
      `INSERT INTO in_app_notifications (
         id, org_id, recipient_membership_id, recipient_account_id, category, dedupe_key, title, body, read_at
       )
       VALUES
         ($1, $2, $3, $4, 'mandatory_security', 'k1', 'Already Read Notice', 'Body 1', now()),
         ($5, $2, $3, $4, 'mandatory_security', 'k2', 'Still Unread Notice', 'Body 2', NULL),
         ($6, $2, $7, $8, 'mandatory_security', 'k3', 'Member Notice', 'Body 3', NULL)`,
      [nReadId, org.orgId, org.membershipId, owner.accountId, nUnreadId, nMemberUnreadId, memJoin.membershipId, member.accountId]
    );

    // Clear read removes ONLY read item; unread remains intact
    const clearRes = await req('/v1/notifications/clear-read', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(clearRes.status).toBe(200);
    expect(await clearRes.json()).toEqual({ clearedCount: 1 });

    const listAfterClear = (await (
      await req('/v1/notifications/consolidated', { headers: { Authorization: `Bearer ${owner.token}` } })
    ).json()) as { notifications: Array<{ id: string }> };
    expect(listAfterClear.notifications.map((n) => n.id)).toEqual([nUnreadId]);

    // Mark all as read marks Owner's remaining item and NEVER alters Member's notification
    const markAllRes = await req('/v1/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(markAllRes.status).toBe(200);
    expect(await markAllRes.json()).toEqual({ updatedCount: 1 });

    const memberList = (await (
      await req('/v1/notifications/consolidated', { headers: { Authorization: `Bearer ${member.token}` } })
    ).json()) as { notifications: Array<{ id: string; readAt: string | null }> };
    expect(memberList.notifications).toHaveLength(1);
    expect(memberList.notifications[0]!.readAt).toBeNull();
  });

  it('enforces search citation projectId visibility, restricted AI gating, providerIdentity fallback, and org-settings deep-link ACLs', async () => {
    const owner = await seedUser({
      email: 'owner.search@atelier.test',
      displayName: 'Owner',
      providerKind: 'email_password',
      sub: 'auth0|owner-search'
    });
    const externalMember = await seedUser({
      email: 'noprov.name@atelier.test',
      displayName: null,
      providerKind: 'google',
      sub: 'google-oauth2|no-name'
    });
    const emailOnlyNoName = await seedUser({
      email: 'bare.email@atelier.test',
      displayName: null,
      providerKind: 'email_password',
      sub: 'auth0|no-name'
    });

    const org = (await (
      await req('/v1/orgs', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Search Studio' })
      })
    ).json()) as { orgId: string };

    // Bootstrap exposes providerIdentity when displayName is null for OAuth, and null for bare email
    const bootGoogle = (await (
      await req('/v1/auth/bootstrap', { headers: { Authorization: `Bearer ${externalMember.token}` } })
    ).json()) as { account: { displayName: string | null; providerIdentity: string | null } };
    expect(bootGoogle.account.displayName).toBeNull();
    expect(bootGoogle.account.providerIdentity).toBe('Google (noprov.name@atelier.test)');

    const bootEmail = (await (
      await req('/v1/auth/bootstrap', { headers: { Authorization: `Bearer ${emailOnlyNoName.token}` } })
    ).json()) as { account: { displayName: string | null; providerIdentity: string | null } };
    expect(bootEmail.account.displayName).toBeNull();
    expect(bootEmail.account.providerIdentity).toBeNull();

    // Invite externalMember as Member
    const inv = (await (
      await req(`/v1/orgs/${org.orgId}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'noprov.name@atelier.test' })
      })
    ).json()) as { invitationId: string };
    const acceptedExternal = (await (
      await req(`/v1/orgs/${org.orgId}/invitations/${inv.invitationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${externalMember.token}` }
      })
    ).json()) as { membershipId: string };

    // Member is denied /org-settings deep link in bootstrap
    const deniedOrgSettingsBoot = (await (
      await req('/v1/auth/bootstrap?deepLink=%2Forg-settings', {
        headers: { Authorization: `Bearer ${externalMember.token}` }
      })
    ).json()) as { nextDestination: string; sanitizedDeepLink: string | null };
    expect(deniedOrgSettingsBoot.nextDestination).toBe('deep_link_unavailable');
    expect(deniedOrgSettingsBoot.sanitizedDeepLink).toBeNull();

    // Owner updates logo_url directly -> live bootstrap immediately reflects updated orgLogoUrl without re-login
    await db.query(`UPDATE organisations SET logo_url = 'https://cdn.example/logo.png' WHERE id = $1`, [org.orgId]);
    const refreshedBoot = (await (
      await req('/v1/auth/bootstrap', { headers: { Authorization: `Bearer ${externalMember.token}` } })
    ).json()) as { activeMembership: { orgLogoUrl: string | null } };
    expect(refreshedBoot.activeMembership.orgLogoUrl).toBe('https://cdn.example/logo.png');

    // Create private Project + Note as Owner (member has zero Project grant)
    const projRes = await (
      await req('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Secret Wing' })
      })
    ).json() as { projectId: string };

    await db.query(
      `INSERT INTO project_notes (id, org_id, project_id, title, content, content_revision_id, updated_by_account_id)
       VALUES ($1, $2, $3, 'Confidential Terracotta Spec', 'Terracotta facade cladding phase', $4, $5)`,
      [crypto.randomUUID(), org.orgId, projRes.projectId, crypto.randomUUID(), owner.accountId]
    );

    // Unauthorised Member gets ZERO evidence; Owner gets projectId + sourceTitle
    const memberSearch = (await (
      await req('/v1/search', {
        method: 'POST',
        headers: { Authorization: `Bearer ${externalMember.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Terracotta' })
      })
    ).json()) as { evidence: Array<{ projectId?: string }> };
    expect(memberSearch.evidence).toEqual([]);

    const ownerSearch = (await (
      await req('/v1/search', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Terracotta' })
      })
    ).json()) as { evidence: Array<{ projectId?: string; sourceTitle?: string }> };
    expect(ownerSearch.evidence).toHaveLength(1);
    expect(ownerSearch.evidence[0]!.projectId).toBe(projRes.projectId);
    expect(ownerSearch.evidence[0]!.sourceTitle).toBe('Confidential Terracotta Spec');

    // Owner vs Admin boundary on /org-settings/management deep links
    const ownerMgmtBoot = (await (
      await req('/v1/auth/bootstrap?deepLink=%2Forg-settings%2Fmanagement', {
        headers: { Authorization: `Bearer ${owner.token}` }
      })
    ).json()) as { nextDestination: string; sanitizedDeepLink: string | null };
    expect(ownerMgmtBoot.nextDestination).toBe('deep_link_authorized');
    expect(ownerMgmtBoot.sanitizedDeepLink).toBe('/org-settings/management');

    // Restricted org keeps Search working while blocking AI ask
    await db.query(`UPDATE organisations SET lifecycle = 'restricted' WHERE id = $1`, [org.orgId]);
    const restrictedSearch = await req('/v1/search', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Terracotta' })
    });
    expect([200, 201]).toContain(restrictedSearch.status);

    const restrictedAsk = await req('/v1/search/ask', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Terracotta' })
    });
    expect(restrictedAsk.status).toBe(403);

    // Invalid notification UUID returns 422 validation error instead of 500
    const badNotifRead = await req('/v1/notifications/not-a-uuid/read', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(badNotifRead.status).toBe(422);

    // Promote Member to Admin while active and verify Admin is denied /org-settings/management but allowed /billing
    await db.query(`UPDATE organisations SET lifecycle = 'active' WHERE id = $1`, [org.orgId]);
    const promoRes = await req(`/v1/orgs/${org.orgId}/members/${acceptedExternal.membershipId}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' })
    });
    expect([200, 201]).toContain(promoRes.status);

    const adminMgmtBoot = (await (
      await req('/v1/auth/bootstrap?deepLink=%2Forg-settings%2Fmanagement', {
        headers: { Authorization: `Bearer ${externalMember.token}` }
      })
    ).json()) as { nextDestination: string; sanitizedDeepLink: string | null };
    expect(adminMgmtBoot.nextDestination).toBe('deep_link_unavailable');
    expect(adminMgmtBoot.sanitizedDeepLink).toBeNull();

    const adminBillingBoot = (await (
      await req('/v1/auth/bootstrap?deepLink=%2Forg-settings%2Fbilling', {
        headers: { Authorization: `Bearer ${externalMember.token}` }
      })
    ).json()) as { nextDestination: string; sanitizedDeepLink: string | null };
    expect(adminBillingBoot.nextDestination).toBe('deep_link_authorized');
    expect(adminBillingBoot.sanitizedDeepLink).toBe('/org-settings/billing');
  });
});
