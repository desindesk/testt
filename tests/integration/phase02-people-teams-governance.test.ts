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

class MockGovernanceIdentityAdapter implements IdentityProviderAdapter {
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

describe('Phase 02 Integration & Concurrency — People, Teams, Offboarding Continuity & Protected Ownership Governance', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let adapter: MockGovernanceIdentityAdapter;

  beforeAll(async () => {
    adapter = new MockGovernanceIdentityAdapter();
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

  async function regBearer(
    sub: string,
    email: string,
    options?: { name?: string; reauthAt?: string | null }
  ) {
    const accountId = crypto.randomUUID();
    const displayName = options?.name ?? email.split('@')[0]!;
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name, primary_auth_method)
       VALUES ($1, $2, now(), $3, 'google')`,
      [accountId, email.toLowerCase(), displayName]
    );
    await db.query(`INSERT INTO terms_acceptances (account_id, terms_version) VALUES ($1, 'draft')`, [accountId]);
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject, provider_kind, verified_provider_email, is_primary)
       VALUES ($1, 'https://test.auth0.cwos.local/', $2, 'google', $3, true)`,
      [accountId, sub, email.toLowerCase()]
    );
    const token = `tok_${sub}_${crypto.randomBytes(6).toString('hex')}`;
    adapter.registerToken(token, {
      issuer: 'https://test.auth0.cwos.local/',
      providerSubject: sub,
      email,
      emailVerified: true,
      displayName,
      reauthenticatedAt:
        options && 'reauthAt' in options ? (options.reauthAt ?? undefined) : new Date().toISOString()
    });
    return token;
  }

  async function setupOrgAndMember(orgName = 'Studio Phase02') {
    const poToken = await regBearer('po-sub', 'po@studio.test', { name: 'Asha Rao' });
    const createRes = await req('/v1/orgs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: orgName, idempotencyKey: crypto.randomUUID() })
    });
    const org = (await createRes.json()) as { orgId: string; membershipId: string };

    const addActiveMember = async (sub: string, email: string, name: string, reauth = true) => {
      const tok = await regBearer(sub, email, {
        name,
        reauthAt: reauth ? new Date().toISOString() : null
      });
      const invRes = await req(`/v1/orgs/${org.orgId}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const { invitationId } = (await invRes.json()) as { invitationId: string };
      const accRes = await req(`/v1/orgs/${org.orgId}/invitations/${invitationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}` }
      });
      const accepted = (await accRes.json()) as { membershipId: string; activationGeneration: number };
      return { token: tok, membershipId: accepted.membershipId };
    };

    return { orgId: org.orgId, poToken, poMembershipId: org.membershipId, addActiveMember };
  }

  it('enforces People directory ordering, duplicate names, single Member Details <-> Profile source of truth, field-level edit ACLs, and optimistic conflict detection', async () => {
    const { orgId, poToken, addActiveMember } = await setupOrgAndMember();

    const m1 = await addActiveMember('m1-sub', 'alex.one@studio.test', 'Alex Mercer');
    const m2 = await addActiveMember('m2-sub', 'alex.two@studio.test', 'Alex Mercer'); // identical display name!
    const m3 = await addActiveMember('m3-sub', 'zoe@studio.test', 'Zoe Chen');

    // Create a pending invitee -> must NOT appear in active Members!
    await req(`/v1/orgs/${orgId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pending.only@studio.test' })
    });

    // Create 2 Teams both containing m1 -> m1 MUST still appear ONLY ONCE in active Members directory!
    const t1 = (await (await req('/v1/teams', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Architecture' })
    })).json()) as { teamId: string };
    const t2 = (await (await req('/v1/teams', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Interiors' })
    })).json()) as { teamId: string };

    await req(`/v1/teams/${t1.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [m1.membershipId] })
    });
    await req(`/v1/teams/${t2.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [m1.membershipId] })
    });

    const listRes = await (
      await req('/v1/people/members', { headers: { Authorization: `Bearer ${m3.token}` } })
    ).json() as { members: Array<{ membershipId: string; displayName: string; canonicalEmail: string }> };

    expect(listRes.members.filter((m) => m.displayName === 'Alex Mercer')).toHaveLength(2);
    expect(listRes.members.filter((m) => m.membershipId === m1.membershipId)).toHaveLength(1);
    expect(listRes.members.some((m) => m.membershipId === m2.membershipId)).toBe(true);
    expect(listRes.members.some((m) => m.canonicalEmail === 'pending.only@studio.test')).toBe(false);

    // Self-edit through Profile -> reflects identically in People Member Details
    const selfPatch = await req('/v1/profile/me', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${m1.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Alex M. Studio',
        designation: 'Senior Architect',
        phone: '+91-9876543210'
      })
    });
    expect(selfPatch.status).toBe(200);

    const detailViewedByPeer = (await (
      await req(`/v1/people/members/${m1.membershipId}`, {
        headers: { Authorization: `Bearer ${m3.token}` }
      })
    ).json()) as {
      displayName: string;
      designation: string;
      phone: string;
      profileRevision: number;
      teams: Array<{ name: string }>;
      capabilities: { editableFields: string[] };
    };

    expect(detailViewedByPeer.displayName).toBe('Alex M. Studio');
    expect(detailViewedByPeer.designation).toBe('Senior Architect');
    expect(detailViewedByPeer.phone).toBe('+91-9876543210');
    // The list has it too, and finds a person by it.
    const byPhone = (await (await req('/v1/people/members?q=98765', { headers: { Authorization: `Bearer ${m3.token}` } })).json()) as { members: Array<{ displayName: string; phone: string | null }> };
    expect(byPhone.members.map((m) => [m.displayName, m.phone])).toEqual([['Alex M. Studio', '+91-9876543210']]);
    expect(detailViewedByPeer.teams.map((t) => t.name)).toEqual(['Architecture', 'Interiors']);
    expect(detailViewedByPeer.capabilities.editableFields).toEqual([]);

    // Ordinary Member cannot edit colleague OR own Org-managed Employee ID / Extension OR canonicalEmail!
    const peerAttempt = await req(`/v1/people/members/${m1.membershipId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${m3.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ designation: 'Hacked' })
    });
    expect(peerAttempt.status).toBe(403);

    const memberEmpIdAttempt = await req(`/v1/profile/me`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${m1.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: 'EMP-999' })
    });
    expect(memberEmpIdAttempt.status).toBe(403);

    const adminEmailAttempt = await req(`/v1/people/members/${m1.membershipId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ canonicalEmail: 'spoof@studio.test' })
    });
    expect(adminEmailAttempt.status).toBe(400);

    // Owner/Admin updates Extension & Employee ID; visible to active Members
    const orgFieldsUpdate = await req(`/v1/people/members/${m1.membershipId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ extension: '402', employeeId: 'CW-042' })
    });
    expect(orgFieldsUpdate.status).toBe(200);

    const detailSeenByM3 = (await (
      await req(`/v1/people/members/${m1.membershipId}`, {
        headers: { Authorization: `Bearer ${m3.token}` }
      })
    ).json()) as { employeeId: string; extension: string };
    expect(detailSeenByM3.employeeId).toBe('CW-042');
    expect(detailSeenByM3.extension).toBe('402');

    // Stale expectedProfileRevision triggers 409 CONFLICT instead of overwriting concurrent save
    const conflictPatch = await req('/v1/profile/me', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${m1.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        designation: 'Outdated Edit',
        expectedProfileRevision: 1
      })
    });
    expect(conflictPatch.status).toBe(409);
  });

  it('verifies Manage Members ACLs, Admin promotion/demotion, Former Member reinvite without restoring Team/Project grants, and full offboarding Task/Schedule/Private/Notification continuity', async () => {
    const { orgId, poToken, poMembershipId, addActiveMember } = await setupOrgAndMember();

    const mDep = await addActiveMember('dep-sub', 'departing@studio.test', 'Kiran Joshi');
    const mStay = await addActiveMember('stay-sub', 'stayer@studio.test', 'Rhea Kapoor');

    // Ordinary Member is denied access to Manage Members directories
    expect(
      (await req('/v1/people/manage/members', { headers: { Authorization: `Bearer ${mDep.token}` } })).status
    ).toBe(403);
    expect(
      (await req('/v1/people/manage/former-members', { headers: { Authorization: `Bearer ${mDep.token}` } })).status
    ).toBe(403);

    // Give mDep Employee ID + promote to Admin + create a Project + add Team + Project Group
    await req(`/v1/people/members/${mDep.membershipId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: 'EMP-108' })
    });
    const promoteRes = await req(`/v1/orgs/${orgId}/members/${mDep.membershipId}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' })
    });
    expect(promoteRes.status).toBe(200);

    // Verify Admin promotion confers inherent Project Full Access; then demote and re-verify loss
    const projRes = await req('/v1/projects', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Riverfront Tower' })
    });
    const proj = (await projRes.json()) as { projectId: string };
    expect(
      ((await (await req(`/v1/projects/${proj.projectId}`, {
        headers: { Authorization: `Bearer ${mDep.token}` }
      })).json()) as { effectiveAccess: string }).effectiveAccess
    ).toBe('full');

    // Promote mStay to Admin briefly so there is a second active Admin who receives offboarding notice
    await req(`/v1/orgs/${orgId}/members/${mStay.membershipId}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' })
    });

    // Grant direct View + Team Edit to mDep after demoting mDep to Member
    await req(`/v1/orgs/${orgId}/members/${mDep.membershipId}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'member' })
    });
    await req(`/v1/projects/${proj.projectId}/direct-grants/${mDep.membershipId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'view' })
    });

    const team = (await (await req('/v1/teams', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Lighting' })
    })).json()) as { teamId: string };
    await req(`/v1/teams/${team.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [mDep.membershipId, mStay.membershipId] })
    });

    // Seed isolated continuity contracts (Task + Schedule + Private Board + Private Task)
    const depAccRow = await db.query<{ account_id: string }>('SELECT account_id FROM memberships WHERE id = $1', [mDep.membershipId]);
    const depAccountId = depAccRow.rows[0]!.account_id;

    const taskSoleId = crypto.randomUUID();
    const taskMultiId = crypto.randomUUID();
    const taskCompletedId = crypto.randomUUID();
    const taskPrivateId = crypto.randomUUID();
    const futureMeetingId = crypto.randomUUID();

    await db.db.exec(`
      INSERT INTO continuity_task_records (id, org_id, project_id, title, status, is_private, owner_account_id, assignment_state)
      VALUES
        ('${taskSoleId}', '${orgId}', '${proj.projectId}', 'Issue permit drawings', 'open', false, '${depAccountId}', 'assigned'),
        ('${taskMultiId}', '${orgId}', '${proj.projectId}', 'Coordinate MEP risers', 'in_progress', false, '${depAccountId}', 'assigned'),
        ('${taskCompletedId}', '${orgId}', '${proj.projectId}', 'Completed foundation pour', 'completed', false, '${depAccountId}', 'assigned'),
        ('${taskPrivateId}', '${orgId}', NULL, 'Private career journal task', 'open', true, '${depAccountId}', 'assigned');

      INSERT INTO continuity_task_assignees (org_id, task_id, membership_id, member_generation, is_active)
      VALUES
        ('${orgId}', '${taskSoleId}', '${mDep.membershipId}', 1, true),
        ('${orgId}', '${taskMultiId}', '${mDep.membershipId}', 1, true),
        ('${orgId}', '${taskMultiId}', '${mStay.membershipId}', 1, true),
        ('${orgId}', '${taskCompletedId}', '${mDep.membershipId}', 1, true),
        ('${orgId}', '${taskPrivateId}', '${mDep.membershipId}', 1, true);

      INSERT INTO continuity_schedule_items (id, org_id, project_id, title, item_kind, organizer_membership_id, starts_at, ends_at, status, agenda_text, external_calendar_sent, ical_uid)
      VALUES
        ('${futureMeetingId}', '${orgId}', '${proj.projectId}', 'Client Design Review', 'meeting', '${mStay.membershipId}', now() + interval '2 days', now() + interval '2 days 1 hour', 'scheduled', 'Discuss facade options', true, '${futureMeetingId}@creativeworkos.local');

      INSERT INTO continuity_schedule_participants (org_id, schedule_item_id, membership_id, member_generation, participant_role, is_active)
      VALUES
        ('${orgId}', '${futureMeetingId}', '${mDep.membershipId}', 1, 'required', true),
        ('${orgId}', '${futureMeetingId}', '${mStay.membershipId}', 1, 'organizer', true);
    `);

    const boardRes = await req('/v1/my-work/boards', {
      method: 'POST',
      headers: { Authorization: `Bearer ${mDep.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Private Inspiration', description: 'Owner-only secret' })
    });
    const { boardId } = (await boardRes.json()) as { boardId: string };

    // Preview offboarding summary before confirming
    const previewRes = await (
      await req(`/v1/orgs/${orgId}/members/${mDep.membershipId}/offboard-preview`, {
        headers: { Authorization: `Bearer ${poToken}` }
      })
    ).json() as { unassignedTaskCount: number; preservedMultiAssigneeTaskCount: number; flaggedFutureScheduleCount: number };
    expect(previewRes.unassignedTaskCount).toBe(1);
    expect(previewRes.preservedMultiAssigneeTaskCount).toBe(1);
    expect(previewRes.flaggedFutureScheduleCount).toBe(1);

    // Execute offboarding
    const offRes = await req(`/v1/orgs/${orgId}/members/${mDep.membershipId}/offboard`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true })
    });
    expect(offRes.status).toBe(201);

    // Verify Task continuity
    const tasksAfter = await db.query<{ id: string; assignment_state: string; status: string }>(
      `SELECT id, assignment_state, status FROM continuity_task_records WHERE org_id = $1`,
      [orgId]
    );
    const tSole = tasksAfter.rows.find((t) => t.id === taskSoleId)!;
    const tMulti = tasksAfter.rows.find((t) => t.id === taskMultiId)!;
    const tDone = tasksAfter.rows.find((t) => t.id === taskCompletedId)!;
    const tPriv = tasksAfter.rows.find((t) => t.id === taskPrivateId)!;

    expect(tSole.assignment_state).toBe('unassigned');
    expect(tMulti.assignment_state).toBe('assigned'); // mStay remains assigned!
    expect(tDone.status).toBe('completed');
    expect(tPriv.assignment_state).toBe('assigned'); // Private task untouched!

    // Completed historical attribution untouched
    const doneAssignee = await db.query<{ is_active: boolean }>(
      `SELECT is_active FROM continuity_task_assignees WHERE task_id = $1 AND membership_id = $2`,
      [taskCompletedId, mDep.membershipId]
    );
    expect(doneAssignee.rows[0]!.is_active).toBe(true);

    // Future Meeting NOT cancelled, external_calendar_sent untouched, flagged for review!
    const schedAfter = await db.query<{ status: string; needs_review: boolean; external_calendar_sent: boolean }>(
      `SELECT status, needs_review, external_calendar_sent FROM continuity_schedule_items WHERE id = $1`,
      [futureMeetingId]
    );
    expect(schedAfter.rows[0]!.status).toBe('scheduled');
    expect(schedAfter.rows[0]!.needs_review).toBe(true);
    expect(schedAfter.rows[0]!.external_calendar_sent).toBe(true);

    // The people who can do something about it see that someone left, on the Meeting and in the attention lists, until it is settled.
    const asOwner = { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' };
    const reviewOf = async (token = poToken) => ((await (await req(`/v1/schedule/${futureMeetingId}`, { headers: { Authorization: `Bearer ${token}` } })).json()) as { item?: { review?: string } }).item?.review;
    const attention = async () => ((await (await req(`/v1/projects/${proj.projectId}/dashboard`, { headers: asOwner })).json()) as { needsAttention: Array<{ kind: string; targetId: string }> }).needsAttention.filter((one) => one.kind === 'someone_left');
    expect(await reviewOf()).toBe('people_left');
    expect(await attention()).toEqual([expect.objectContaining({ targetId: futureMeetingId })]);
    expect((await req(`/v1/schedule/${futureMeetingId}/reviewed`, { method: 'POST', headers: asOwner, body: '{}' })).status).toBe(201);
    expect(await reviewOf()).toBeUndefined();
    expect(await attention()).toEqual([]);
    // When it was the organiser who left, looking at it is not enough: someone has to take it over.
    await db.query(`UPDATE continuity_schedule_items SET organizer_membership_id = $1, needs_review = true WHERE id = $2`, [mDep.membershipId, futureMeetingId]);
    expect(await reviewOf()).toBe('organiser_left');
    expect((await req(`/v1/schedule/${futureMeetingId}/reviewed`, { method: 'POST', headers: asOwner, body: '{}' })).status).toBe(409);
    expect((await req(`/v1/schedule/${futureMeetingId}/take-over-organiser`, { method: 'POST', headers: asOwner, body: '{}' })).status).toBe(201);
    expect(await reviewOf()).toBeUndefined();
    await db.query(`UPDATE continuity_schedule_items SET organizer_membership_id = $1 WHERE id = $2`, [mStay.membershipId, futureMeetingId]);

    // Private Board remains inaccessible to Primary Owner (403 FORBIDDEN)
    expect(
      (await req(`/v1/my-work/boards/${boardId}`, { headers: { Authorization: `Bearer ${poToken}` } })).status
    ).toBe(403);

    // Consolidated notification received ONCE by Admin (mStay) and Primary Owner (poMembershipId),
    // and automatically disappears at read time if mStay is demoted back to 'member'!
    const adminNotices = (await (
      await req('/v1/notifications/consolidated', { headers: { Authorization: `Bearer ${mStay.token}` } })
    ).json()) as { notifications: Array<{ category: string }> };
    expect(adminNotices.notifications.filter((n) => n.category === 'member_offboarded')).toHaveLength(1);

    await req(`/v1/orgs/${orgId}/members/${mStay.membershipId}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'member' })
    });
    const demotedNotices = (await (
      await req('/v1/notifications/consolidated', { headers: { Authorization: `Bearer ${mStay.token}` } })
    ).json()) as { notifications: Array<{ category: string }> };
    expect(demotedNotices.notifications.filter((n) => n.category === 'member_offboarded')).toHaveLength(0);

    // Reinvite Former Member preserving historical membershipId + Employee ID, returning STRICTLY as 'member'
    const reinvRes = await (
      await req(`/v1/orgs/${orgId}/members/${mDep.membershipId}/reinvite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${poToken}` }
      })
    ).json() as { invitationId: string };

    const acceptReinv = await (
      await req(`/v1/orgs/${orgId}/invitations/${reinvRes.invitationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${mDep.token}` }
      })
    ).json() as { membershipId: string; role: string; activationGeneration: number };
    expect(acceptReinv.membershipId).toBe(mDep.membershipId);
    expect(acceptReinv.role).toBe('member');
    expect(acceptReinv.activationGeneration).toBe(3);

    // Preserved Employee ID available while old Project direct grant / Team link stay inactive
    const rejoinedDetails = (await (
      await req(`/v1/people/members/${mDep.membershipId}`, { headers: { Authorization: `Bearer ${poToken}` } })
    ).json()) as { employeeId: string; teams: Array<{ teamId: string }> };
    expect(rejoinedDetails.employeeId).toBe('EMP-108');
    expect(rejoinedDetails.teams).toEqual([]);
    expect(
      (await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${mDep.token}` } })).status
    ).toBe(403);
    expect(poMembershipId).toBeTruthy();
  });

  it('verifies Organisation Teams CRUD, live impact + Full-Access individual retention, Project Group pruning, and Archive -> Restore without auto-relinking', async () => {
    const { orgId, poToken, addActiveMember } = await setupOrgAndMember();
    const mA = await addActiveMember('teama-sub', 'teama@studio.test', 'Nisha Verma');
    const pendingRes = await req(`/v1/orgs/${orgId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pending.team@studio.test' })
    });
    expect(pendingRes.status).toBe(201);

    // Create 2 Projects + 2 Teams; link Team 1 & Team 2 to Project 1; Team 1 only to Project 2
    const proj1 = (await (await req('/v1/projects', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Hotel Pavilion' })
    })).json()) as { projectId: string };
    const proj2 = (await (await req('/v1/projects', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Bamboo Pavilion' })
    })).json()) as { projectId: string };

    const team1 = (await (await req('/v1/teams', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Design Core' })
    })).json()) as { teamId: string };
    expect(team1.teamId).toBeTruthy();

    // Link empty Team1 (View) and Team2 (Edit) -> adding Member later inherits access live!
    const team2 = (await (await req('/v1/teams', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'BIM Leads' })
    })).json()) as { teamId: string };

    await req(`/v1/projects/${proj1.projectId}/linked-teams/${team1.teamId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'view' })
    });
    await req(`/v1/projects/${proj1.projectId}/linked-teams/${team2.teamId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });
    await req(`/v1/projects/${proj2.projectId}/linked-teams/${team1.teamId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });

    // Reject adding nonexistent/pending membership to Team
    const badAdd = await req(`/v1/teams/${team1.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [crypto.randomUUID()] })
    });
    expect(badAdd.status).toBe(412);

    // Add active member to Team1 & Team2
    await req(`/v1/teams/${team1.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [mA.membershipId] })
    });
    await req(`/v1/teams/${team2.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [mA.membershipId] })
    });

    // Seed Project Group placement on Proj1 & Proj2 for mA
    await db.db.exec(`
      INSERT INTO project_groups (id, org_id, project_id, name) VALUES
        ('77777777-7777-4777-8777-777777777771', '${orgId}', '${proj1.projectId}', 'Phase A Group'),
        ('77777777-7777-4777-8777-777777777772', '${orgId}', '${proj2.projectId}', 'Bamboo Group');
      INSERT INTO project_group_members (org_id, project_id, group_id, membership_id) VALUES
        ('${orgId}', '${proj1.projectId}', '77777777-7777-4777-8777-777777777771', '${mA.membershipId}'),
        ('${orgId}', '${proj2.projectId}', '77777777-7777-4777-8777-777777777772', '${mA.membershipId}');
    `);

    // Rename Team1 preserves stable teamId and linked Projects
    const renameRes = await req(`/v1/teams/${team1.teamId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Architecture & Concept' })
    });
    expect(renameRes.status).toBe(200);

    // Preview impact removing mA from Team1 without retaining Proj2, WITH retaining Proj2 via retainProjectIds?
    // First remove mA WITHOUT retention from Team1 -> keeps Proj1 access (Team2 Edit + Group!), loses Proj2 access & Proj2 Group pruned!
    const rmTeam1 = await req(`/v1/teams/${team1.teamId}/members/${mA.membershipId}/remove`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ retainProjectIds: [] })
    });
    expect(rmTeam1.status).toBe(200);

    // Still has Proj1 (via Team2), lost Proj2
    expect((await req(`/v1/projects/${proj1.projectId}`, { headers: { Authorization: `Bearer ${mA.token}` } })).status).toBe(200);
    expect((await req(`/v1/projects/${proj2.projectId}`, { headers: { Authorization: `Bearer ${mA.token}` } })).status).toBe(403);

    const groupsAfter = await db.query<{ project_id: string }>(
      `SELECT project_id FROM project_group_members WHERE membership_id = $1`,
      [mA.membershipId]
    );
    expect(groupsAfter.rows.map((r) => r.project_id)).toEqual([proj1.projectId]);

    // Re-add mA to Team1, then remove WITH retainProjectIds: [proj2.projectId] -> explicit direct Project Team grant kept!
    await req(`/v1/teams/${team1.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [mA.membershipId] })
    });
    await req(`/v1/teams/${team1.teamId}/members/${mA.membershipId}/remove`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ retainProjectIds: [proj2.projectId] })
    });
    expect((await req(`/v1/projects/${proj2.projectId}`, { headers: { Authorization: `Bearer ${mA.token}` } })).status).toBe(200);

    // Archive Team2 -> mA loses Team2-derived Proj1 access; Restore Team2 -> MUST NOT auto-relink Proj1!
    const archRes = await req(`/v1/teams/${team2.teamId}/archive`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}` }
    });
    expect(archRes.status).toBe(200);
    expect((await req(`/v1/projects/${proj1.projectId}`, { headers: { Authorization: `Bearer ${mA.token}` } })).status).toBe(403);

    const restoreRes = await (
      await req(`/v1/teams/${team2.teamId}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${poToken}` }
      })
    ).json() as { restored: boolean; relinkedProjectsCount: number };
    expect(restoreRes.restored).toBe(true);
    expect(restoreRes.relinkedProjectsCount).toBe(0);
    // Still NO restored Proj1 access!
    expect((await req(`/v1/projects/${proj1.projectId}`, { headers: { Authorization: `Bearer ${mA.token}` } })).status).toBe(403);
  });

  it('enforces Protected Ownership Governance: Add Owner + Acceptance, Transfer Primary Ownership + Acceptance, Voluntary Step-Down, Primary Owner Remove/Demote & Recovery, Leave Org', async () => {
    const { orgId, poToken, poMembershipId, addActiveMember } = await setupOrgAndMember();

    const mNoReauth = await addActiveMember('noreauth-sub', 'noreauth@studio.test', 'No Reauth', false);
    const mSecond = await addActiveMember('owner2-sub', 'owner2@studio.test', 'Rohan Mehta', true);
    const mThird = await addActiveMember('owner3-sub', 'owner3@studio.test', 'Leela Iyer', true);

    // Promote mNoReauth to Admin -> Admin is blocked from Ownership Governance (403)
    await req(`/v1/orgs/${orgId}/members/${mNoReauth.membershipId}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' })
    });
    expect(
      (await req(`/v1/orgs/${orgId}/governance`, { headers: { Authorization: `Bearer ${mNoReauth.token}` } })).status
    ).toBe(403);

    // Primary Owner initiates Add Owner for mSecond -> stays 'member' until explicit recipient acceptance!
    const addOwnerInit = await req(`/v1/orgs/${orgId}/governance/owners/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetMembershipId: mSecond.membershipId, reauthAssertion: 'reauth-ok', confirm: true })
    });
    expect(addOwnerInit.status).toBe(201);
    const { requestId: addOwnerReqId } = (await addOwnerInit.json()) as { requestId: string };

    // Before acceptance, mSecond is NOT Owner yet (cannot open /governance -> 403)
    expect(
      (await req(`/v1/orgs/${orgId}/governance`, { headers: { Authorization: `Bearer ${mSecond.token}` } })).status
    ).toBe(403);

    // Wrong recipient cannot accept
    expect(
      (
        await req(`/v1/orgs/${orgId}/governance/requests/${addOwnerReqId}/accept`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${mThird.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ reauthAssertion: 'reauth-ok', accept: true })
        })
      ).status
    ).toBe(403);

    // Intended recipient explicitly accepts -> becomes Owner
    const acceptAddOwner = await req(`/v1/orgs/${orgId}/governance/requests/${addOwnerReqId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${mSecond.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reauthAssertion: 'reauth-ok', accept: true })
    });
    expect(acceptAddOwner.status).toBe(200);
    expect(
      (await req(`/v1/orgs/${orgId}/governance`, { headers: { Authorization: `Bearer ${mSecond.token}` } })).status
    ).toBe(200);

    // Ordinary Owner CANNOT initiate Primary Transfer or remove/demote another Owner
    expect(
      (
        await req(`/v1/orgs/${orgId}/governance/primary-owner/initiate-transfer`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${mSecond.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetMembershipId: mThird.membershipId,
            reauthAssertion: 'reauth-ok',
            consequencesReviewed: true
          })
        })
      ).status
    ).toBe(403);

    // Ordinary Owner MAY initiate Add Owner for mThird + mThird accepts
    const secondAddReq = (await (
      await req(`/v1/orgs/${orgId}/governance/owners/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${mSecond.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetMembershipId: mThird.membershipId, reauthAssertion: 'reauth-ok', confirm: true })
      })
    ).json()) as { requestId: string };
    await req(`/v1/orgs/${orgId}/governance/requests/${secondAddReq.requestId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${mThird.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reauthAssertion: 'reauth-ok', accept: true })
    });

    // Primary Owner initiates Transfer Primary Ownership to mSecond (Primary Owner remains PO until acceptance!)
    const xferInit = (await (
      await req(`/v1/orgs/${orgId}/governance/primary-owner/initiate-transfer`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetMembershipId: mSecond.membershipId,
          reauthAssertion: 'reauth-ok',
          consequencesReviewed: true
        })
      })
    ).json()) as { requestId: string };

    // Prior to acceptance, original Primary Owner STILL blocked from leaving/stepping down!
    expect(
      (
        await req(`/v1/orgs/${orgId}/leave`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirm: true, reauthAssertion: 'reauth-ok' })
        })
      ).status
    ).toBe(403);

    // Successor accepts -> mSecond becomes Primary Owner atomically; former Primary stays ordinary Owner!
    const acceptXfer = await req(`/v1/orgs/${orgId}/governance/requests/${xferInit.requestId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${mSecond.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reauthAssertion: 'reauth-ok', accept: true })
    });
    expect(acceptXfer.status).toBe(200);

    const orgRow = await db.query<{ primary_owner_membership_id: string }>(
      `SELECT primary_owner_membership_id FROM organisations WHERE id = $1`,
      [orgId]
    );
    expect(orgRow.rows[0]!.primary_owner_membership_id).toBe(mSecond.membershipId);

    // New Primary Owner demotes mThird Owner -> 'member' WITHOUT mThird approval!
    const demoteOwner = await req(`/v1/orgs/${orgId}/governance/owners/manage`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${mSecond.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetMembershipId: mThird.membershipId,
        action: 'demote_to_member',
        reauthAssertion: 'reauth-ok',
        confirm: true
      })
    });
    expect(demoteOwner.status).toBe(200);

    // Former Primary Owner (now ordinary Owner) can Leave Organisation (with fresh reauth) -> account free!
    const formerPoLeave = await req(`/v1/orgs/${orgId}/leave`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true, reauthAssertion: 'reauth-ok' })
    });
    expect(formerPoLeave.status).toBe(200);
    expect(poMembershipId).toBeTruthy();

    // Unavailable Primary Owner verified support recovery (never majority voting / instant takeover)
    const recRes = await req(`/v1/orgs/${orgId}/governance/recovery-request`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${mNoReauth.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetUnavailablePoMembershipId: mSecond.membershipId,
        reason: 'Primary Owner unreachable following hardware failure during project delivery.'
      })
    });
    expect(recRes.status).toBe(201);
    const recBody = (await recRes.json()) as {
      selfServiceTakeoverAllowed: boolean;
      majorityVotingAllowed: boolean;
      status: string;
    };
    expect(recBody.status).toBe('pending_verification');
    expect(recBody.selfServiceTakeoverAllowed).toBe(false);
    expect(recBody.majorityVotingAllowed).toBe(false);
  });

  it('prevents TOCTOU concurrency races between Member offboarding and simultaneous Team add / Direct grant', async () => {
    const { orgId, poToken, addActiveMember } = await setupOrgAndMember();
    const mRace = await addActiveMember('race-sub', 'race@studio.test', 'Race Target');

    const proj = (await (await req('/v1/projects', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Race Project' })
    })).json()) as { projectId: string };
    const team = (await (await req('/v1/teams', {
      method: 'POST',
      headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Race Team' })
    })).json()) as { teamId: string };

    // Race offboardMember concurrently against addTeamMembers and setDirectGrant!
    await Promise.all([
      req(`/v1/orgs/${orgId}/members/${mRace.membershipId}/offboard`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${poToken}` }
      }),
      req(`/v1/teams/${team.teamId}/members`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ membershipIds: [mRace.membershipId] })
      }),
      req(`/v1/projects/${proj.projectId}/direct-grants/${mRace.membershipId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${poToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ level: 'edit' })
      })
    ]);

    // Whichever order serialised in PostgreSQL, NO active membership, Team link, or Project grant may survive!
    const memState = await db.query<{ state: string }>(
      `SELECT state FROM memberships WHERE id = $1`,
      [mRace.membershipId]
    );
    expect(memState.rows[0]!.state).toBe('former');

    const survivingTeamLinks = await db.query<{ id: string }>(
      `SELECT id FROM team_memberships WHERE membership_id = $1 AND is_active = true`,
      [mRace.membershipId]
    );
    expect(survivingTeamLinks.rows).toHaveLength(0);

    const survivingDirectGrants = await db.query<{ id: string }>(
      `SELECT id FROM project_direct_grants WHERE membership_id = $1 AND is_active = true`,
      [mRace.membershipId]
    );
    expect(survivingDirectGrants.rows).toHaveLength(0);

    // Offboarded user immediately denied Project access
    expect((await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${mRace.token}` } })).status).toBe(403);
  });
});
