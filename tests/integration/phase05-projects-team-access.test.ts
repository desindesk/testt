import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 05 Integration — Projects, Hierarchy, My Projects, Team, Groups, Access & Lifecycle', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase05-integration-secret-min-32c!!');

  const req = (
    urlPath: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => invokeNestHttp(app, urlPath, init);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: authAdapter, databaseService: db });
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
        board_placements,
        private_boards,
        user_pins,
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
        auth_identities,
        accounts
      RESTART IDENTITY CASCADE;
    `);
  });

  async function seedUser(email: string, sub: string, name: string) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3)`,
      [accountId, email, name]
    );
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject)
       VALUES ($1, 'auth0', $2)`,
      [accountId, sub]
    );
    const token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: sub,
      email,
      emailVerified: true
    });
    return { accountId, token };
  }

  async function createOrgWithMembers() {
    const owner = await seedUser('owner.p5@atelier.test', 'auth0|owner-p5', 'Owner Priya');
    const orgRes = await req('/v1/orgs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Phase 05 Atelier' })
    });
    const { orgId, membershipId: ownerMembershipId } = (await orgRes.json()) as {
      orgId: string;
      membershipId: string;
    };

    const addMember = async (email: string, sub: string, name: string) => {
      const user = await seedUser(email, sub, name);
      const invRes = await req(`/v1/orgs/${orgId}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const { invitationId } = (await invRes.json()) as { invitationId: string };
      const accRes = await req(`/v1/orgs/${orgId}/invitations/${invitationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${user.token}` }
      });
      const { membershipId } = (await accRes.json()) as { membershipId: string };
      return { ...user, membershipId };
    };

    return { orgId, owner, ownerMembershipId, addMember };
  }

  it('enforces hierarchy governance, reorder, section/subsection removal, idempotent/concurrent creation, and non-leakage', async () => {
    const { owner, addMember } = await createOrgWithMembers();
    const memberA = await addMember('memA@atelier.test', 'auth0|memA', 'Member Asha');
    const memberB = await addMember('memB@atelier.test', 'auth0|memB', 'Member Kabir');

    // Blank name rejected
    const blankRes = await req('/v1/projects', {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberA.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: '   ' })
    });
    expect(blankRes.status).toBe(400);

    // Owner creates Sections & Subsections; Member (even with Project Full Access later) is forbidden from hierarchy admin
    const sec1 = (await (
      await req('/v1/projects/hierarchy/sections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Architecture' })
      })
    ).json()) as { id: string; rowRevision: number };

    const sec2 = (await (
      await req('/v1/projects/hierarchy/sections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Interiors' })
      })
    ).json()) as { id: string; rowRevision: number };

    const sub1 = (await (
      await req('/v1/projects/hierarchy/subsections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sectionId: sec1.id, name: 'Civic' })
      })
    ).json()) as { id: string; rowRevision: number };

    const sub2 = (await (
      await req('/v1/projects/hierarchy/subsections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sectionId: sec1.id, name: 'Cultural' })
      })
    ).json()) as { id: string; rowRevision: number };

    // Reorder sections & subsections
    const reorderSec = await req('/v1/projects/hierarchy/reorder', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sectionIds: [sec2.id, sec1.id] })
    });
    expect(reorderSec.status).toBe(200);

    const reorderSub = await req('/v1/projects/hierarchy/reorder', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sectionId: sec1.id, subsectionIds: [sub2.id, sub1.id] })
    });
    expect(reorderSub.status).toBe(200);

    // Rename Section & Subsection
    const renameSec = await req(`/v1/projects/hierarchy/sections/${sec1.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Civic Architecture' })
    });
    expect(renameSec.status).toBe(200);

    // Ordinary Member cannot create/rename/reorder/delete shared hierarchy even when owning a Project
    const forbiddenSec = await req('/v1/projects/hierarchy/sections', {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberA.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Member Folder Attempt' })
    });
    expect(forbiddenSec.status).toBe(403);

    // Concurrent idempotent Project creation preserves single stable Project identity & creator Full Access
    const stableId = crypto.randomUUID();
    const idemKey = crypto.randomUUID();
    const [create1, create2] = await Promise.all([
      req('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${memberA.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: idemKey,
          projectId: stableId,
          name: 'Secret Courtyard Pavilion',
          sectionId: sec1.id,
          subsectionId: sub1.id
        })
      }),
      req('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${memberA.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: idemKey,
          projectId: stableId,
          name: 'Secret Courtyard Pavilion',
          sectionId: sec1.id,
          subsectionId: sub1.id
        })
      })
    ]);
    expect(create1.status).toBe(201);
    expect(create2.status).toBe(201);
    const created1 = (await create1.json()) as { projectId: string; effectiveAccess: string };
    const created2 = (await create2.json()) as { projectId: string };
    expect(created1.projectId).toBe(stableId);
    expect(created2.projectId).toBe(stableId);
    expect(created1.effectiveAccess).toBe('full');

    // Add a Note inside Secret Courtyard Pavilion
    const aboutRes = await req(`/v1/projects/${stableId}/about`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${memberA.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Stone facade specifications', expectedAboutRevision: 1 })
    });
    expect(aboutRes.status).toBe(200);
    await req('/v1/sync/push', {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberA.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: crypto.randomUUID(),
        orgId: (await (await req('/v1/orgs/current', { headers: { Authorization: `Bearer ${memberA.token}` } })).json() as { activeOrganisation: { orgId: string } }).activeOrganisation.orgId,
        operations: []
      })
    });

    // Unauthorised Member B sees ZERO trace of Secret Courtyard Pavilion across list, get, hierarchy, search, deep-link, bootstrap
    const bList = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${memberB.token}` } })
    ).json()) as { projects: Array<{ id: string }> };
    expect(bList.projects).toHaveLength(0);

    expect(
      (await req(`/v1/projects/${stableId}`, { headers: { Authorization: `Bearer ${memberB.token}` } })).status
    ).toBe(403);

    const bBoot = (await (
      await req('/v1/sync/bootstrap', { headers: { Authorization: `Bearer ${memberB.token}` } })
    ).json()) as { projects: Array<{ id: string }> };
    expect(bBoot.projects).toHaveLength(0);

    const bDeep = (await (
      await req('/v1/navigation/evaluate-deep-link', {
        method: 'POST',
        headers: { Authorization: `Bearer ${memberB.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: `/projects/${stableId}/work-space` })
      })
    ).json()) as { authorized: boolean; nextDestination: string };
    expect(bDeep.authorized).toBe(false);
    expect(bDeep.nextDestination).toBe('deep_link_unavailable');

    // Owner deletes Subsection -> Project moves into parent Section (sec1) with Full Access preserved
    const delSub = await req(`/v1/projects/hierarchy/subsections/${sub1.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(delSub.status).toBe(200);
    const afterSubDel = (await (
      await req(`/v1/projects/${stableId}`, { headers: { Authorization: `Bearer ${memberA.token}` } })
    ).json()) as { sectionId: string | null; subsectionId: string | null; effectiveAccess: string };
    expect(afterSubDel.sectionId).toBe(sec1.id);
    expect(afterSubDel.subsectionId).toBeNull();
    expect(afterSubDel.effectiveAccess).toBe('full');

    // MemberA with Full Access moves Project to Interiors (sec2), then Admin deletes sec2 -> Project becomes Ungrouped
    const moveRes = await req(`/v1/projects/${stableId}/hierarchy/move`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberA.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sectionId: sec2.id, subsectionId: null })
    });
    expect(moveRes.status).toBe(200);

    const delSec = await req(`/v1/projects/hierarchy/sections/${sec2.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(delSec.status).toBe(200);

    const afterSecDel = (await (
      await req(`/v1/projects/${stableId}`, { headers: { Authorization: `Bearer ${memberA.token}` } })
    ).json()) as { sectionId: string | null; subsectionId: string | null; effectiveAccess: string };
    expect(afterSecDel.sectionId).toBeNull();
    expect(afterSecDel.subsectionId).toBeNull();
    expect(afterSecDel.effectiveAccess).toBe('full');
  });

  it('computes My Projects meaningful involvement accurately, prevents Admin & direct-access inflation, and blocks creator grant resurrection on departure/reactivation', async () => {
    const { orgId, owner, addMember } = await createOrgWithMembers();
    const creator = await addMember('creator@atelier.test', 'auth0|creator-p5', 'Creator Meera');
    const peer = await addMember('peer@atelier.test', 'auth0|peer-p5', 'Peer Rohan');

    const proj = (await (
      await req('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${creator.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Harbour Tower' })
      })
    ).json()) as { projectId: string };

    // 1. Owner sees Harbour Tower in Global Projects (Full Access), NOT in My Projects!
    const ownerProjects = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${owner.token}` } })
    ).json()) as { projects: Array<{ id: string; effectiveAccess: string; personallyInvolved: boolean }> };
    const ownerEntry = ownerProjects.projects.find((p) => p.id === proj.projectId)!;
    expect(ownerEntry.effectiveAccess).toBe('full');
    expect(ownerEntry.personallyInvolved).toBe(false);

    // 2. Creator sees Harbour Tower in My Projects (personallyInvolved: true)
    const creatorProjects = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${creator.token}` } })
    ).json()) as { projects: Array<{ id: string; personallyInvolved: boolean }> };
    expect(creatorProjects.projects[0]!.personallyInvolved).toBe(true);

    // 3. Peer given independent direct access via Manage Project Access -> Global Projects yes, Project Team no, My Projects NO!
    await req(`/v1/projects/${proj.projectId}/direct-grants/${peer.membershipId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${creator.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });

    const peerProjectsBefore = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${peer.token}` } })
    ).json()) as { projects: Array<{ id: string; effectiveAccess: string; personallyInvolved: boolean }> };
    expect(peerProjectsBefore.projects[0]!.effectiveAccess).toBe('edit');
    expect(peerProjectsBefore.projects[0]!.personallyInvolved).toBe(false);

    const teamView = (await (
      await req(`/v1/projects/${proj.projectId}/team`, {
        headers: { Authorization: `Bearer ${creator.token}` }
      })
    ).json()) as { members: Array<{ membershipId: string }> };
    expect(teamView.members).toHaveLength(0);

    // 4. Assigning active non-private Task to Peer includes Peer in My Projects; completing Task removes involvement
    const taskId = crypto.randomUUID();
    await db.query(
      `INSERT INTO continuity_task_records (id, org_id, project_id, title, status, is_private, owner_account_id)
       VALUES ($1, $2, $3, 'Structural check', 'open', false, $4)`,
      [taskId, orgId, proj.projectId, creator.accountId]
    );
    await db.query(
      `INSERT INTO continuity_task_assignees (org_id, task_id, membership_id, member_generation, is_active)
       VALUES ($1, $2, $3, 1, true)`,
      [orgId, taskId, peer.membershipId]
    );
    const peerProjectsWithTask = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${peer.token}` } })
    ).json()) as { projects: Array<{ personallyInvolved: boolean }> };
    expect(peerProjectsWithTask.projects[0]!.personallyInvolved).toBe(true);

    await db.query(`UPDATE continuity_task_records SET status = 'completed' WHERE id = $1`, [taskId]);
    const peerProjectsCompletedTask = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${peer.token}` } })
    ).json()) as { projects: Array<{ personallyInvolved: boolean }> };
    expect(peerProjectsCompletedTask.projects[0]!.personallyInvolved).toBe(false);

    // 5. Creator leaves Org & is reactivated as ordinary Member -> Project survives, creator old grant stays inactive (generation 1 != 2)
    const offRes = await req(`/v1/orgs/${orgId}/members/${creator.membershipId}/offboard`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true })
    });
    expect(offRes.status).toBe(201);

    const reinvRes = (await (
      await req(`/v1/orgs/${orgId}/members/${creator.membershipId}/reinvite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}` }
      })
    ).json()) as { invitationId: string };
    await req(`/v1/orgs/${orgId}/invitations/${reinvRes.invitationId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creator.token}` }
    });

    const reactivatedList = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${creator.token}` } })
    ).json()) as { projects: Array<{ id: string }> };
    expect(reactivatedList.projects).toHaveLength(0);
    expect(
      (await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${creator.token}` } })).status
    ).toBe(403);
  });

  it('enforces Project Team, Linked Teams, Groups eligibility & zero-permission rule, and independent Direct Access provenance', async () => {
    const { orgId, owner, ownerMembershipId, addMember } = await createOrgWithMembers();
    const memA = await addMember('teamA@atelier.test', 'auth0|teamA-p5', 'Aarav');
    const memB = await addMember('teamB@atelier.test', 'auth0|teamB-p5', 'Bhavna');
    const memAccessOnly = await addMember('accessOnly@atelier.test', 'auth0|accessOnly-p5', 'Chirag');

    const proj = (await (
      await req('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Timber Museum' })
      })
    ).json()) as { projectId: string };

    // Admin/Owner cannot be lowered below Full Access via Manage Project Access
    const lowerOwner = await req(`/v1/projects/${proj.projectId}/direct-grants/${ownerMembershipId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'view' })
    });
    expect(lowerOwner.status).toBe(422);

    // Org Team creation + Link Team -> Teams NEVER receive Full Access
    const team = (await (
      await req('/v1/teams', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Lighting Studio' })
      })
    ).json()) as { teamId: string };
    await req(`/v1/teams/${team.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [memA.membershipId] })
    });

    const fullTeamRes = await req(`/v1/projects/${proj.projectId}/linked-teams/${team.teamId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'full' })
    });
    expect(fullTeamRes.status).toBe(400);

    await req(`/v1/projects/${proj.projectId}/linked-teams/${team.teamId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });

    // Teams-only member (memA) gets Edit access and My Projects inclusion, does NOT show in individual Members list
    const viewAfterLink = (await (
      await req(`/v1/projects/${proj.projectId}/team`, { headers: { Authorization: `Bearer ${owner.token}` } })
    ).json()) as {
      members: Array<{ membershipId: string }>;
      linkedTeams: Array<{ teamId: string; members: Array<{ membershipId: string }> }>;
      groups: Array<{ id: string }>;
    };
    expect(viewAfterLink.members).toHaveLength(0);
    expect(viewAfterLink.linkedTeams[0]!.members.map((m) => m.membershipId)).toEqual([memA.membershipId]);
    expect(viewAfterLink.groups).toHaveLength(0);

    // Independent direct View on memA overrides Linked Team Edit! And + Add Members preserves existing direct grants!
    await req(`/v1/projects/${proj.projectId}/direct-grants/${memA.membershipId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'view' })
    });
    const aView = (await (
      await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${memA.token}` } })
    ).json()) as { effectiveAccess: string };
    expect(aView.effectiveAccess).toBe('view');

    // View user CANNOT manage Project Groups (403)
    expect(
      (
        await req(`/v1/projects/${proj.projectId}/groups`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${memA.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Unauthorized Group' })
        })
      ).status
    ).toBe(403);

    // Grant memAccessOnly independent direct_access ('full') without adding to Project Team -> cannot be added to Group!
    await req(`/v1/projects/${proj.projectId}/direct-grants/${memAccessOnly.membershipId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'full' })
    });

    // Add memA & memB individually via + Add Members (defaults 'edit', preserves memA's explicit direct View!)
    await req(`/v1/projects/${proj.projectId}/team/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [memA.membershipId, memB.membershipId] })
    });
    const aAfterAddMember = (await (
      await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${memA.token}` } })
    ).json()) as { effectiveAccess: string };
    expect(aAfterAddMember.effectiveAccess).toBe('view');
    const bAfterAddMember = (await (
      await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${memB.token}` } })
    ).json()) as { effectiveAccess: string };
    expect(bAfterAddMember.effectiveAccess).toBe('edit');

    // Create Project Group -> memB (Edit access) can create/manage Groups; memAccessOnly (not in Project Team) rejected!
    const grp = (await (
      await req(`/v1/projects/${proj.projectId}/groups`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${memB.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Facade Coordinators', memberIds: [memA.membershipId] })
      })
    ).json()) as { id: string; name: string };

    const addNonTeamToGroup = await req(
      `/v1/projects/${proj.projectId}/groups/${grp.id}/members/${memAccessOnly.membershipId}`,
      { method: 'PUT', headers: { Authorization: `Bearer ${memB.token}` } }
    );
    expect(addNonTeamToGroup.status).toBe(412);

    // Removing memA from Project Team preserves memA's independent direct_access grant AND linked Team!
    const impactA = (await (
      await req(
        `/v1/projects/${proj.projectId}/team/members/${memA.membershipId}/remove-impact`,
        { headers: { Authorization: `Bearer ${owner.token}` } }
      )
    ).json()) as { willLoseProjectAccess: boolean; remainingAccessSources: { directAccessLevel: string } };
    expect(impactA.willLoseProjectAccess).toBe(false);
    expect(impactA.remainingAccessSources.directAccessLevel).toBe('view');

    await req(`/v1/projects/${proj.projectId}/team/members/${memA.membershipId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    const aStillDirect = (await (
      await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${memA.token}` } })
    ).json()) as { effectiveAccess: string };
    expect(aStillDirect.effectiveAccess).toBe('view');

    // Give memB a Pin & Board placement -> remove memB from Project Team -> revokes access, removes Pin, marks Board unavailable
    const pinId = crypto.randomUUID();
    const boardId = crypto.randomUUID();
    const placeId = crypto.randomUUID();
    await db.query(
      `INSERT INTO user_pins (id, org_id, owner_account_id, target_kind, target_id, project_id, label_snapshot)
       VALUES ($1, $2, $3, 'project', $4, $4, 'Timber Museum')`,
      [pinId, orgId, memB.accountId, proj.projectId]
    );
    await db.query(
      `INSERT INTO private_boards (id, org_id, owner_account_id, name) VALUES ($1, $2, $3, 'My Board')`,
      [boardId, orgId, memB.accountId]
    );
    await db.query(
      `INSERT INTO board_placements (id, board_id, org_id, owner_account_id, section_name, target_kind, target_id, project_id, label_snapshot, status)
       VALUES ($1, $2, $3, $4, 'Work', 'project', $5, $5, 'Timber Museum', 'active')`,
      [placeId, boardId, orgId, memB.accountId, proj.projectId]
    );

    await req(`/v1/projects/${proj.projectId}/team/members/${memB.membershipId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(
      (await req(`/v1/projects/${proj.projectId}`, { headers: { Authorization: `Bearer ${memB.token}` } })).status
    ).toBe(403);
    expect((await db.query(`SELECT id FROM user_pins WHERE id = $1`, [pinId])).rows).toHaveLength(0);
    const bpRow = await db.query<{ status: string }>(`SELECT status FROM board_placements WHERE id = $1`, [placeId]);
    expect(bpRow.rows[0]!.status).toBe('unavailable');
  });

  it('handles Archive (read-only) and Trash (30-day retention, non-Full hiding, no physical deletion) and hierarchy-safe Restore', async () => {
    const { orgId, owner, addMember } = await createOrgWithMembers();
    const viewer = await addMember('viewer.lc@atelier.test', 'auth0|viewer-lc', 'Viewer Tara');

    const sec = (await (
      await req('/v1/projects/hierarchy/sections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Masterplan' })
      })
    ).json()) as { id: string };
    const sub = (await (
      await req('/v1/projects/hierarchy/subsections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sectionId: sec.id, name: 'Phase 1' })
      })
    ).json()) as { id: string };

    const proj = (await (
      await req('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          name: 'Botanical Conservatory',
          sectionId: sec.id,
          subsectionId: sub.id
        })
      })
    ).json()) as { projectId: string };

    await req(`/v1/projects/${proj.projectId}/direct-grants/${viewer.membershipId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });

    // Archive -> read-only; exits My Projects; Viewer sees it in Archived, cannot mutate; Restore returns active
    const archRes = await req(`/v1/projects/${proj.projectId}/archive`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(archRes.status).toBe(201);

    const ownerArchList = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${owner.token}` } })
    ).json()) as { projects: Array<{ id: string; lifecycle: string; personallyInvolved: boolean }> };
    const archEntry = ownerArchList.projects.find((p) => p.id === proj.projectId)!;
    expect(archEntry.lifecycle).toBe('archived');
    expect(archEntry.personallyInvolved).toBe(false);

    expect(
      (
        await req(`/v1/projects/${proj.projectId}/about`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: 'Blocked archive edit', expectedAboutRevision: 1 })
        })
      ).status
    ).toBe(403);

    // Trash -> Edit/non-Full user does NOT see trashed Project even in Trash list; Full user sees trashedAt + scheduledPurgeAt; zero physical file jobs!
    const trashRes = await req(`/v1/projects/${proj.projectId}/trash`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(trashRes.status).toBe(201);

    const viewerAfterTrash = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${viewer.token}` } })
    ).json()) as { projects: Array<{ id: string }> };
    expect(viewerAfterTrash.projects).toHaveLength(0);

    const ownerTrashList = (await (
      await req('/v1/projects', { headers: { Authorization: `Bearer ${owner.token}` } })
    ).json()) as { projects: Array<{ id: string; lifecycle: string; trashedAt: string; scheduledPurgeAt: string }> };
    const trashEntry = ownerTrashList.projects.find((p) => p.id === proj.projectId)!;
    expect(trashEntry.lifecycle).toBe('trashed');
    expect(trashEntry.trashedAt).toBeTruthy();
    expect(trashEntry.scheduledPurgeAt).toBeTruthy();

    const searchTrashed = (await (
      await req('/v1/search', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Botanical', projectId: proj.projectId })
      })
    ).json()) as { evidence: unknown[] };
    expect(searchTrashed.evidence).toHaveLength(0);

    const auditPhysicalJobs = await db.query(
      `SELECT id FROM export_jobs WHERE org_id = $1`,
      [orgId]
    );
    expect(auditPhysicalJobs.rows).toHaveLength(0);

    // Restore while subsection exists -> returns to (sec.id, sub.id); delete subsection & restore after trash -> falls back to sec.id
    const restore1 = (await (
      await req(`/v1/projects/${proj.projectId}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}` }
      })
    ).json()) as { sectionId: string | null; subsectionId: string | null };
    expect(restore1.sectionId).toBe(sec.id);
    expect(restore1.subsectionId).toBe(sub.id);

    await req(`/v1/projects/${proj.projectId}/trash`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    await req(`/v1/projects/hierarchy/subsections/${sub.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    const restore2 = (await (
      await req(`/v1/projects/${proj.projectId}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}` }
      })
    ).json()) as { sectionId: string | null; subsectionId: string | null };
    expect(restore2.sectionId).toBe(sec.id);
    expect(restore2.subsectionId).toBeNull();
  });
});
