import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 11 Integration — Organisation Contacts & Project Contacts API', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase11-integration-secret-min-32c!!');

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
        contact_duplicate_flags,
        project_contacts,
        person_contacts,
        company_contacts,
        project_direct_grants,
        projects,
        memberships,
        organisations,
        auth_identities,
        accounts
      RESTART IDENTITY CASCADE;
    `);
  });

  async function seedActor(params: {
    email: string;
    sub: string;
    orgId?: string;
    role?: 'owner' | 'admin' | 'member';
  }) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3)`,
      [accountId, params.email, params.sub]
    );
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject)
       VALUES ($1, 'auth0', $2)`,
      [accountId, params.sub]
    );
    const token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: params.sub,
      email: params.email,
      emailVerified: true
    });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    let orgId = params.orgId;
    let membershipId = '';
    if (!orgId) {
      const orgRes = await req('/v1/orgs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ displayName: 'Phase 11 Studio' })
      });
      expect(orgRes.status).toBe(201);
      const body = (await orgRes.json()) as { orgId: string; membershipId: string };
      orgId = body.orgId;
      membershipId = body.membershipId;
    } else {
      membershipId = crypto.randomUUID();
      await db.query(
        `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
         VALUES ($1, $2, $3, $4, 'active', 1)`,
        [membershipId, orgId, accountId, params.role ?? 'member']
      );
    }
    return { accountId, orgId, membershipId, headers };
  }

  async function createProject(headers: Record<string, string>, name: string) {
    const res = await req('/v1/projects', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name, idempotencyKey: crypto.randomUUID() })
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { projectId?: string; id?: string };
    return body.projectId ?? body.id!;
  }

  it('supports atomic provisional Company + Person + Project creation, flat Project Contacts, and strict permission boundaries', async () => {
    const owner = await seedActor({ email: 'owner@p11.test', sub: 'auth0|p11-owner' });
    const editor = await seedActor({
      email: 'editor@p11.test',
      sub: 'auth0|p11-editor',
      orgId: owner.orgId,
      role: 'member'
    });
    const viewer = await seedActor({
      email: 'viewer@p11.test',
      sub: 'auth0|p11-viewer',
      orgId: owner.orgId,
      role: 'member'
    });

    const projectA = await createProject(owner.headers, 'Harbour Museum');
    const projectSecret = await createProject(owner.headers, 'Confidential Tower');

    // Grant editor Edit on projectA, viewer View on projectA (neither has access to projectSecret)
    await req(`/v1/projects/${projectA}/direct-grants/${editor.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'edit' })
    });
    await req(`/v1/projects/${projectA}/direct-grants/${viewer.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Editor atomically creates Person + provisional Company + direct Project A association
    const createRes = await req('/v1/contacts/people', {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({
        name: 'Elena Vance',
        designation: 'Facade Lead',
        emails: ['elena@nordicfacade.example'],
        phones: ['+45 555 0199'],
        provisionalCompany: {
          name: 'Nordic Facade Studio',
          website: 'https://nordicfacade.example'
        },
        addToProject: {
          projectId: projectA,
          projectRole: 'Facade Consultant'
        }
      })
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      person: { id: string; companyId: string; companyName: string | null; rowRevision: number };
      createdCompanyId: string | null;
      projectAssociationId: string | null;
    };
    expect(created.person.companyName).toBe('Nordic Facade Studio');
    expect(created.person.companyId).toBe(created.createdCompanyId);
    expect(created.projectAssociationId).toBeTruthy();

    // Adding a Person to Project A must NOT automatically add their Company to Project A
    const projContactsRes = await req(`/v1/projects/${projectA}/contacts`, {
      method: 'GET',
      headers: viewer.headers
    });
    expect(projContactsRes.status).toBe(200);
    const projContacts = (await projContactsRes.json()) as {
      people: Array<{ contactId: string; projectRole: string }>;
      companies: Array<{ contactId: string }>;
    };
    expect(projContacts.people).toHaveLength(1);
    expect(projContacts.people[0]?.contactId).toBe(created.person.id);
    expect(projContacts.people[0]?.projectRole).toBe('Facade Consultant');
    expect(projContacts.companies).toHaveLength(0);

    // Duplicate association for the same Person in the same Project is rejected (409)
    const dupAssocRes = await req(`/v1/projects/${projectA}/contacts`, {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({
        contactKind: 'person',
        contactId: created.person.id,
        projectRole: 'Second Role'
      })
    });
    expect(dupAssocRes.status).toBe(409);

    // Project View CANNOT add, edit Project Role, or remove Project Contacts (403)
    const viewerAddRes = await req(`/v1/projects/${projectA}/contacts`, {
      method: 'POST',
      headers: viewer.headers,
      body: JSON.stringify({
        contactKind: 'company',
        contactId: created.createdCompanyId!,
        projectRole: 'Fabricator'
      })
    });
    expect(viewerAddRes.status).toBe(403);

    const viewerEditRoleRes = await req(
      `/v1/projects/${projectA}/contacts/${created.projectAssociationId}`,
      {
        method: 'PATCH',
        headers: viewer.headers,
        body: JSON.stringify({ projectRole: 'Unauthorized Change' })
      }
    );
    expect(viewerEditRoleRes.status).toBe(403);

    const viewerRemoveRes = await req(
      `/v1/projects/${projectA}/contacts/${created.projectAssociationId}`,
      { method: 'DELETE', headers: viewer.headers }
    );
    expect(viewerRemoveRes.status).toBe(403);

    // YET Project View (as an active Org Member) CAN edit ordinary shared Organisation Contact details!
    const viewerEditSharedRes = await req(`/v1/contacts/people/${created.person.id}`, {
      method: 'PATCH',
      headers: viewer.headers,
      body: JSON.stringify({
        designation: 'Senior Facade Lead',
        expectedRevision: created.person.rowRevision
      })
    });
    expect(viewerEditSharedRes.status).toBe(200);

    // Owner links the same Person directly to Confidential Tower
    const ownerSecretLink = await req(`/v1/projects/${projectSecret}/contacts`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        contactKind: 'person',
        contactId: created.person.id,
        projectRole: 'Peer Reviewer'
      })
    });
    expect(ownerSecretLink.status).toBe(201);

    // Person Details for viewer MUST only show authorised direct Projects (Harbour Museum, NOT Confidential Tower)
    const viewerDetailsRes = await req(`/v1/contacts/people/${created.person.id}`, {
      method: 'GET',
      headers: viewer.headers
    });
    expect(viewerDetailsRes.status).toBe(200);
    const viewerDetails = (await viewerDetailsRes.json()) as {
      projectsAssociated: Array<{ projectId: string; projectName: string; projectRole: string }>;
    };
    expect(viewerDetails.projectsAssociated.map((p) => p.projectId)).toEqual([projectA]);

    // Company Details MUST NOT inherit Person's Projects (direct associations only)
    const companyDetailsRes = await req(`/v1/contacts/companies/${created.createdCompanyId!}`, {
      method: 'GET',
      headers: owner.headers
    });
    expect(companyDetailsRes.status).toBe(200);
    const companyDetails = (await companyDetailsRes.json()) as {
      linkedPeople: Array<{ id: string }>;
      projectsAssociated: Array<{ projectId: string }>;
    };
    expect(companyDetails.linkedPeople).toHaveLength(1);
    expect(companyDetails.projectsAssociated).toHaveLength(0);

    // Global Search exposes active Contact without leaking Confidential Tower
    const searchRes = await req('/v1/search', {
      method: 'POST',
      headers: viewer.headers,
      body: JSON.stringify({ query: 'Elena' })
    });
    expect(searchRes.status).toBe(201);
    const searchBody = (await searchRes.json()) as {
      evidence: Array<{ sourceRecordId: string; sourceTitle: string; sourceVersion: string }>;
    };
    const contactHit = searchBody.evidence.find((r) => r.sourceVersion.startsWith('contact_person:'));
    expect(contactHit?.sourceRecordId).toBe(created.person.id);
    expect(contactHit?.sourceTitle).toContain('Elena Vance');
    expect(JSON.stringify(searchBody)).not.toContain('Confidential Tower');

    // Removing a Project Contact leaves the shared Organisation Contact intact
    const removeRes = await req(
      `/v1/projects/${projectA}/contacts/${created.projectAssociationId}`,
      { method: 'DELETE', headers: editor.headers }
    );
    expect(removeRes.status).toBe(200);
    const stillExistsRes = await req(`/v1/contacts/people/${created.person.id}`, {
      method: 'GET',
      headers: owner.headers
    });
    expect(stillExistsRes.status).toBe(200);
  });

  it('enforces archive/restore/permanent-delete rules, archived-Company protection, and Owner/Admin-only same-Company merges', async () => {
    const owner = await seedActor({ email: 'owner2@p11.test', sub: 'auth0|p11-owner2' });
    const member = await seedActor({
      email: 'member2@p11.test',
      sub: 'auth0|p11-member2',
      orgId: owner.orgId,
      role: 'member'
    });
    const projectA = await createProject(owner.headers, 'River Bridge');
    const projectB = await createProject(owner.headers, 'Station Plaza');

    // Create two Companies
    const comp1Res = await req('/v1/contacts/companies', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ name: 'Apex Engineering', website: 'apex.example' })
    });
    const comp1 = ((await comp1Res.json()) as { company: { id: string; rowRevision: number } }).company;

    const comp2Res = await req('/v1/contacts/companies', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ name: 'Beta Engineering', website: 'beta.example' })
    });
    const comp2 = ((await comp2Res.json()) as { company: { id: string } }).company;

    // Create two Person duplicates at Apex + one same-name Person at Beta
    const p1Res = await req('/v1/contacts/people', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        name: 'Sam Patel',
        designation: 'Director',
        companyId: comp1.id,
        emails: ['sam@apex.example']
      })
    });
    const p1 = ((await p1Res.json()) as { person: { id: string } }).person;

    const p1DupRes = await req('/v1/contacts/people', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        name: 'Samuel Patel',
        designation: 'Director',
        companyId: comp1.id,
        emails: ['sam@apex.example', 's.patel@apex.example']
      })
    });
    const p1Dup = ((await p1DupRes.json()) as { person: { id: string } }).person;

    const pOtherEmployerRes = await req('/v1/contacts/people', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        name: 'Sam Patel',
        designation: 'Partner',
        companyId: comp2.id,
        emails: ['sam@beta.example']
      })
    });
    const pOtherEmployer = ((await pOtherEmployerRes.json()) as { person: { id: string } }).person;

    // Member can flag duplicate for Owner/Admin review
    const flagRes = await req('/v1/contacts/duplicate-flags', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        contactKind: 'person',
        primaryContactId: p1.id,
        duplicateContactId: p1Dup.id,
        reason: 'Same email and company'
      })
    });
    expect(flagRes.status).toBe(201);

    // Link p1 and p1Dup both to projectA (overlapping) and p1Dup to projectB
    await req(`/v1/projects/${projectA}/contacts`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ contactKind: 'person', contactId: p1.id, projectRole: 'Lead' })
    });
    await req(`/v1/projects/${projectA}/contacts`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ contactKind: 'person', contactId: p1Dup.id, projectRole: 'Advisor' })
    });
    await req(`/v1/projects/${projectB}/contacts`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ contactKind: 'person', contactId: p1Dup.id, projectRole: 'Reviewer' })
    });

    // Member CANNOT archive used Person p1 or Company comp1 (has linked People)
    expect((await req(`/v1/contacts/people/${p1.id}/archive`, { method: 'POST', headers: member.headers })).status).toBe(403);
    expect((await req(`/v1/contacts/companies/${comp1.id}/archive`, { method: 'POST', headers: member.headers })).status).toBe(403);

    // Member CANNOT merge Contacts (403)
    const memberMergeRes = await req('/v1/contacts/merge', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        contactKind: 'person',
        primaryContactId: p1.id,
        duplicateContactId: p1Dup.id
      })
    });
    expect(memberMergeRes.status).toBe(403);

    // Owner CANNOT merge Person Contacts from DIFFERENT Companies (403)
    const crossEmployerMergeRes = await req('/v1/contacts/merge', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        contactKind: 'person',
        primaryContactId: p1.id,
        duplicateContactId: pOtherEmployer.id
      })
    });
    expect(crossEmployerMergeRes.status).toBe(403);

    // Owner CAN merge same-Company duplicates and reconcile conflicting Project Role on projectA
    const validPersonMergeRes = await req('/v1/contacts/merge', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        contactKind: 'person',
        primaryContactId: p1.id,
        duplicateContactId: p1Dup.id,
        resolvedProjectRoles: { [projectA]: 'Lead & Advisor' }
      })
    });
    expect(validPersonMergeRes.status).toBe(201);

    // Verify merged Person has both projectA (with reconciled role) and projectB, and merged emails
    const mergedPersonRes = await req(`/v1/contacts/people/${p1.id}`, {
      method: 'GET',
      headers: owner.headers
    });
    expect(mergedPersonRes.status).toBe(200);
    const mergedPerson = (await mergedPersonRes.json()) as {
      person: { emails: string[] };
      projectsAssociated: Array<{ projectId: string; projectRole: string }>;
    };
    expect(mergedPerson.person.emails).toContain('s.patel@apex.example');
    expect(mergedPerson.projectsAssociated).toHaveLength(2);
    expect(mergedPerson.projectsAssociated.find((p) => p.projectId === projectA)?.projectRole).toBe(
      'Lead & Advisor'
    );

    // Company merge preserves linked People independently (does NOT merge p1 and pOtherEmployer!)
    const compMergeRes = await req('/v1/contacts/merge', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        contactKind: 'company',
        primaryContactId: comp1.id,
        duplicateContactId: comp2.id
      })
    });
    expect(compMergeRes.status).toBe(201);

    const comp1AfterRes = await req(`/v1/contacts/companies/${comp1.id}`, {
      method: 'GET',
      headers: owner.headers
    });
    const comp1After = (await comp1AfterRes.json()) as {
      company: { rowRevision: number };
      linkedPeople: Array<{ id: string }>;
    };
    expect(comp1After.linkedPeople.map((p) => p.id).sort()).toEqual([p1.id, pOtherEmployer.id].sort());

    // Owner archives comp1 (even though it has linked People); linked People remain active,
    // editing archived Company does NOT auto-restore it, and new Person cannot link archived Company
    const archiveCompRes = await req(`/v1/contacts/companies/${comp1.id}/archive`, {
      method: 'POST',
      headers: owner.headers
    });
    expect(archiveCompRes.status).toBe(201);

    const editArchivedCompRes = await req(`/v1/contacts/companies/${comp1.id}`, {
      method: 'PATCH',
      headers: member.headers,
      body: JSON.stringify({
        description: 'Updated while archived',
        expectedRevision: comp1After.company.rowRevision
      })
    });
    expect(editArchivedCompRes.status).toBe(200);
    const editedArchivedComp = (await editArchivedCompRes.json()) as { lifecycle: string };
    expect(editedArchivedComp.lifecycle).toBe('archived');

    const linkArchivedCompRes = await req('/v1/contacts/people', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ name: 'New Hire', companyId: comp1.id })
    });
    expect(linkArchivedCompRes.status).toBe(409);

    // Unused Contact can be archived by Member, but permanently deleted ONLY by Owner/Admin
    const unusedRes = await req('/v1/contacts/people', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ name: 'Temp Contact' })
    });
    const unused = ((await unusedRes.json()) as { person: { id: string } }).person;

    expect((await req(`/v1/contacts/people/${unused.id}/archive`, { method: 'POST', headers: member.headers })).status).toBe(201);
    expect((await req(`/v1/contacts/people/${unused.id}`, { method: 'DELETE', headers: member.headers })).status).toBe(403);
    expect((await req(`/v1/contacts/people/${unused.id}`, { method: 'DELETE', headers: owner.headers })).status).toBe(200);

    // Owner CANNOT permanently delete a USED Contact
    expect((await req(`/v1/contacts/people/${p1.id}`, { method: 'DELETE', headers: owner.headers })).status).toBe(403);
  });
});
