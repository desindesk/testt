import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseService } from '@cwos/api';
import { STUDIO_ORGS, STUDIO_PROJECT_NAMES, uuid } from '../main/populate/studio-list';

const ISSUER = 'https://local-demo.creativeworkos.invalid/';
export const POPULATED_PASSWORD = 'StudioQA!2026';

const localSubjectForEmail = (email: string) =>
  `auth0|local-demo-${crypto.createHash('sha256').update(email).digest('hex').slice(0, 24)}`;

const hashPassword = (password: string, salt: string) =>
  crypto.scryptSync(password, salt, 64).toString('hex');


const NOTES: Array<[title: string, content: string]> = [
  ['What the client wants', '<p>Daylight in every room, a shaded court and little upkeep.</p><p>The kitchen has to open to the court.</p>'],
  ['Materials agreed', '<p>Kota stone in the court, oak inside, lime plaster on the walls.</p>'],
  ['Site visit', '<p>The road is lower than the survey says. The neem tree stays.</p><ul><li>Measure the east wall again</li><li>Ask the neighbour about the drain</li></ul>'],
  ['Questions for the engineer', '<ul><li>Can the beam be 450 mm?</li><li>Is a column in the court needed?</li></ul>'],
  ['Permit', '<p>The authority approves walls up to three metres. The parapet counts.</p>'],
  ['Kitchen', '<p>Island of 2.4 m, sink to the window. Appliances come from the client.</p>'],
  ['Budget', '<p>Ten percent is kept for changes on site.</p>'],
  ['Lighting', '<p>Warm light, 2700 K. No spots over the beds.</p>']
];
const FIRST = ['Asha', 'Ravi', 'Leela', 'Imran', 'Nisha', 'Joseph', 'Kiran', 'Fatima', 'Suresh', 'Anita', 'George', 'Pooja', 'Vijay', 'Mary', 'Hari', 'Zoya', 'Dev', 'Latha', 'Peter', 'Uma', 'Naveen', 'Rosa', 'Balu', 'Ines', 'Farid'];
const LAST = ['Raman', 'Fernandes', 'Khan', 'Shetty', 'Das', 'Thomas'];
const FIRM_WORK = ['Stone and paving', 'Structural engineers', 'Water, power and air', 'Plants and trees', 'Lighting', 'Doors, windows and kitchens'];
const FIRMS = ['Stonecraft', 'Beam & Bolt Engineers', 'Clearwater MEP', 'Greenline Nursery', 'Lumen Lighting', 'Oak & Iron Joinery'];

export interface PopulatedAccountDef {
  index: number;
  email: string;
  displayName: string;
  orgIndex: 0 | 1 | 2;
  role: 'owner' | 'admin' | 'member';
  projectGrant: 'full' | 'edit' | 'view' | 'none';
}

export function buildPopulatedAccounts(): PopulatedAccountDef[] {
  const accounts: PopulatedAccountDef[] = [
    // Meridian Architecture Studio (18 accounts)
    { index: 1, email: 'owner@meridian-arch.test', displayName: 'Aarav Menon', orgIndex: 0, role: 'owner', projectGrant: 'full' },
    { index: 2, email: 'co-owner@meridian-arch.test', displayName: 'Meera Iyer', orgIndex: 0, role: 'owner', projectGrant: 'full' },
    { index: 3, email: 'admin1@meridian-arch.test', displayName: 'Rohan Kapoor', orgIndex: 0, role: 'admin', projectGrant: 'full' },
    { index: 4, email: 'admin2@meridian-arch.test', displayName: 'Priya Nair', orgIndex: 0, role: 'admin', projectGrant: 'full' },
    { index: 5, email: 'architect1@meridian-arch.test', displayName: 'Karthik Subramanian', orgIndex: 0, role: 'member', projectGrant: 'full' },
    { index: 6, email: 'architect2@meridian-arch.test', displayName: 'Ananya Sharma', orgIndex: 0, role: 'member', projectGrant: 'edit' },
    { index: 7, email: 'architect3@meridian-arch.test', displayName: 'Vikram Desai', orgIndex: 0, role: 'member', projectGrant: 'edit' },
    { index: 8, email: 'designer1@meridian-arch.test', displayName: 'Divya Krishnan', orgIndex: 0, role: 'member', projectGrant: 'edit' },
    { index: 9, email: 'designer2@meridian-arch.test', displayName: 'Siddharth Rao', orgIndex: 0, role: 'member', projectGrant: 'edit' },
    { index: 10, email: 'designer3@meridian-arch.test', displayName: 'Neha Kulkarni', orgIndex: 0, role: 'member', projectGrant: 'edit' },
    { index: 11, email: 'bim1@meridian-arch.test', displayName: 'Arjun Verma', orgIndex: 0, role: 'member', projectGrant: 'edit' },
    { index: 12, email: 'site1@meridian-arch.test', displayName: 'Lakshmi Sundaram', orgIndex: 0, role: 'member', projectGrant: 'edit' },
    { index: 13, email: 'viewer1@meridian-arch.test', displayName: 'Sanjay Pillai', orgIndex: 0, role: 'member', projectGrant: 'view' },
    { index: 14, email: 'viewer2@meridian-arch.test', displayName: 'Kavya Reddy', orgIndex: 0, role: 'member', projectGrant: 'view' },
    { index: 15, email: 'viewer3@meridian-arch.test', displayName: 'Nikhil Joshi', orgIndex: 0, role: 'member', projectGrant: 'view' },
    { index: 16, email: 'intern1@meridian-arch.test', displayName: 'Shruti Bose', orgIndex: 0, role: 'member', projectGrant: 'view' },
    { index: 17, email: 'noaccess@meridian-arch.test', displayName: 'Deepak Malhotra', orgIndex: 0, role: 'member', projectGrant: 'none' },
    { index: 18, email: 'consultant@meridian-arch.test', displayName: 'Tara Bhatia', orgIndex: 0, role: 'member', projectGrant: 'view' },
    // Form & Material Interiors (6 accounts)
    { index: 19, email: 'owner@form-material.test', displayName: 'Elena Vance', orgIndex: 1, role: 'owner', projectGrant: 'full' },
    { index: 20, email: 'admin@form-material.test', displayName: 'Marcus Chen', orgIndex: 1, role: 'admin', projectGrant: 'full' },
    { index: 21, email: 'interior1@form-material.test', displayName: 'Sofia Rossi', orgIndex: 1, role: 'member', projectGrant: 'edit' },
    { index: 22, email: 'interior2@form-material.test', displayName: 'Liam OConnor', orgIndex: 1, role: 'member', projectGrant: 'edit' },
    { index: 23, email: 'materials@form-material.test', displayName: 'Zara Ahmed', orgIndex: 1, role: 'member', projectGrant: 'edit' },
    { index: 24, email: 'viewer@form-material.test', displayName: 'Noah Brooks', orgIndex: 1, role: 'member', projectGrant: 'view' },
    // Urban Field Design (6 accounts)
    { index: 25, email: 'owner@urban-field.test', displayName: 'Clara Lindqvist', orgIndex: 2, role: 'owner', projectGrant: 'full' },
    { index: 26, email: 'admin@urban-field.test', displayName: 'David Kim', orgIndex: 2, role: 'admin', projectGrant: 'full' },
    { index: 27, email: 'planner1@urban-field.test', displayName: 'Maya Patel', orgIndex: 2, role: 'member', projectGrant: 'edit' },
    { index: 28, email: 'landscape1@urban-field.test', displayName: 'Lucas Silva', orgIndex: 2, role: 'member', projectGrant: 'edit' },
    { index: 29, email: 'gis@urban-field.test', displayName: 'Hannah Park', orgIndex: 2, role: 'member', projectGrant: 'edit' },
    { index: 30, email: 'viewer@urban-field.test', displayName: 'Omar Farooq', orgIndex: 2, role: 'member', projectGrant: 'view' }
  ];
  return accounts;
}

/**
 * Deterministically populates the embedded PGlite database & local demo local-users.json
 * for the `creative os populate` edition when the database is empty.
 */
/** The seed writes Projects and Notes directly, so it adds the change feed entries the API would have written; devices learn of them from that feed. */
async function addMissingFeedEntries(db: DatabaseService): Promise<void> {
  await db.query(
    `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
     SELECT p.org_id, 'org_shared', 'project', p.id, p.row_revision, 'upsert',
            jsonb_build_object('id', p.id, 'name', p.name, 'sectionId', p.section_id, 'subsectionId', p.subsection_id,
              'aboutContent', p.about_content, 'aboutRevision', p.about_revision, 'hierarchyRevision', p.hierarchy_revision,
              'lifecycle', p.lifecycle)
       FROM projects p
      WHERE p.lifecycle <> 'trashed'
        AND NOT EXISTS (SELECT 1 FROM sync_change_log l WHERE l.org_id = p.org_id AND l.record_kind = 'project' AND l.record_id = p.id)`
  );
  await db.query(
    `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
     SELECT n.org_id, 'org_shared', 'project_note', n.id, n.row_revision, 'upsert',
            jsonb_build_object('id', n.id, 'projectId', n.project_id, 'title', n.title, 'content', n.content, 'categoryId', n.category_id, 'contentRevisionId', n.content_revision_id)
       FROM project_notes n
      WHERE n.lifecycle = 'active'
        AND NOT EXISTS (SELECT 1 FROM sync_change_log l WHERE l.org_id = n.org_id AND l.record_kind = 'project_note' AND l.record_id = n.id)`
  );
}

export async function seedStudioPopulateDatabase(
  db: DatabaseService,
  dataDir: string
): Promise<{ seeded: boolean; counts?: Record<string, number> }> {
  const existing = await db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM accounts');
  if (Number(existing.rows[0]?.count ?? '0') > 0) {
    await addMissingFeedEntries(db);
    return { seeded: false };
  }

  const accounts = buildPopulatedAccounts();
  const usersFile = path.join(dataDir, 'local-users.json');
  const usersMap: Record<string, { userId: string; salt: string; hash: string }> = fs.existsSync(usersFile)
    ? (JSON.parse(fs.readFileSync(usersFile, 'utf8')) as Record<string, { userId: string; salt: string; hash: string }>)
    : {};

  // 1. Seed 30 working authenticated accounts + auth_identities
  for (const acc of accounts) {
    const accountId = uuid('b0000001', acc.index);
    const subject = localSubjectForEmail(acc.email);
    const salt = crypto.createHash('sha256').update(`salt-${acc.email}`).digest('hex').slice(0, 32);
    usersMap[acc.email] = { userId: subject, salt, hash: hashPassword(POPULATED_PASSWORD, salt) };

    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3) ON CONFLICT (id) DO NOTHING`,
      [accountId, acc.email, acc.displayName]
    );
    await db.query(
      `INSERT INTO auth_identities (id, account_id, issuer, provider_subject)
       VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      [uuid('b0000002', acc.index), accountId, ISSUER, subject]
    );
  }
  fs.writeFileSync(usersFile, JSON.stringify(usersMap, null, 2), { mode: 0o600 });

  // 2. Seed 3 Organisations + 30 Memberships inside one transaction so deferred Primary Owner FK validates at commit
  const orgOwnerMembershipIds = [uuid('c0000001', 1), uuid('c0000001', 19), uuid('c0000001', 25)];
  await db.withTransaction(async (tx) => {
    for (let i = 0; i < STUDIO_ORGS.length; i++) {
      const org = STUDIO_ORGS[i]!;
      await tx.query(
        `INSERT INTO organisations (id, display_name, lifecycle, primary_owner_membership_id, entitlement_verified_through)
         VALUES ($1, $2, 'active', $3, now() + interval '365 days') ON CONFLICT (id) DO NOTHING`,
        [org.id, org.name, orgOwnerMembershipIds[i]!]
      );
    }

    for (const acc of accounts) {
      const org = STUDIO_ORGS[acc.orgIndex]!;
      await tx.query(
        `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
         VALUES ($1, $2, $3, $4, 'active', 1) ON CONFLICT (id) DO NOTHING`,
        [uuid('c0000001', acc.index), org.id, uuid('b0000001', acc.index), acc.role]
      );
    }
  });

  // 3. Seed 25 Projects + Direct Grants
  for (let p = 0; p < STUDIO_PROJECT_NAMES.length; p++) {
    const orgIndex = p < 15 ? 0 : p < 21 ? 1 : 2;
    const org = STUDIO_ORGS[orgIndex]!;
    const creatorMembershipId = orgOwnerMembershipIds[orgIndex]!;
    const projectId = uuid('d0000001', p + 1);
    const lifecycle = p === 14 ? 'archived' : 'active';
    await db.query(
      `INSERT INTO projects (id, org_id, name, lifecycle, creator_membership_id, row_revision)
       VALUES ($1, $2, $3, $4, $5, 1) ON CONFLICT (id) DO NOTHING`,
      [projectId, org.id, STUDIO_PROJECT_NAMES[p]!, lifecycle, creatorMembershipId]
    );

    // Grant access to members of the same org according to their role profile
    for (const acc of accounts) {
      if (acc.orgIndex !== orgIndex || acc.role === 'owner' || acc.role === 'admin' || acc.projectGrant === 'none') continue;
      await db.query(
        `INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level, is_active)
         VALUES ($1, $2, $3, 1, $4, true) ON CONFLICT (project_id, membership_id, member_generation) DO NOTHING`,
        [org.id, projectId, uuid('c0000001', acc.index), acc.projectGrant]
      );
    }
  }

  // 4. Seed 200 Project Notes (8 per project)
  for (let i = 1; i <= 200; i++) {
    const pIdx = (i - 1) % 25;
    const orgIndex = pIdx < 15 ? 0 : pIdx < 21 ? 1 : 2;
    const org = STUDIO_ORGS[orgIndex]!;
    const projectId = uuid('d0000001', pIdx + 1);
    const authorId = uuid('b0000001', orgIndex === 0 ? 1 : orgIndex === 1 ? 19 : 25);
    await db.query(
      `INSERT INTO project_notes (id, org_id, project_id, title, content, content_revision_id, updated_by_account_id, row_revision)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 1) ON CONFLICT (id) DO NOTHING`,
      [
        uuid('e0000001', i),
        org.id,
        projectId,
        ...NOTES[Math.floor((i - 1) / 25) % NOTES.length]!,
        uuid('e0000002', i),
        authorId
      ]
    );
  }

  // 5. Seed the firms the Contacts work for
  for (let f = 0; f < FIRMS.length * STUDIO_ORGS.length; f++) {
    const s = Math.floor(f / FIRMS.length), name = FIRMS[f % FIRMS.length]!, web = name.toLowerCase().replace(/[^a-z]+/g, '-');
    await db.query(
      `INSERT INTO company_contacts (id, org_id, name, description, website, general_email, phone, updated_by_account_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING`,
      [uuid('c2000001', f + 1), STUDIO_ORGS[s]!.id, name, FIRM_WORK[f % FIRMS.length], `https://${web}.test`, `office@${web}.test`, `+91-44-2800-${1000 + f}`, uuid('b0000001', [1, 19, 25][s]!)]
    );
  }

  // 6. Seed 150 Contacts
  for (let c = 1; c <= 150; c++) {
    const orgIndex = c <= 90 ? 0 : c <= 120 ? 1 : 2;
    const org = STUDIO_ORGS[orgIndex]!;
    const actorId = uuid('b0000001', orgIndex === 0 ? 1 : orgIndex === 1 ? 19 : 25);
    await db.query(
      `INSERT INTO person_contacts (id, org_id, name, designation, emails, phones, lifecycle, row_revision, updated_by_account_id, company_id)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, 'active', 1, $7, $8) ON CONFLICT (id) DO NOTHING`,
      [
        uuid('c1000001', c),
        org.id,
        `${FIRST[(c - 1) % 25]} ${LAST[Math.floor((c - 1) / 25)]}`,
        ['Sales', 'Structural Engineer', 'MEP Consultant', 'Site Manager', 'Lighting Designer', 'Joiner'][c % 6]!,
        JSON.stringify([`${FIRST[(c - 1) % 25]!.toLowerCase()}.${LAST[Math.floor((c - 1) / 25)]!.toLowerCase()}@${FIRMS[c % 6]!.toLowerCase().replace(/[^a-z]+/g, '-')}.test`]),
        JSON.stringify([`+91-98000-${String(10000 + c).slice(-5)}`]),
        actorId,
        uuid('c2000001', orgIndex * FIRMS.length + (c % FIRMS.length) + 1)
      ]
    );
  }

  // 7. Seed 100 Pins
  for (let pin = 1; pin <= 100; pin++) {
    const acc = accounts[(pin - 1) % 20]!;
    const org = STUDIO_ORGS[acc.orgIndex]!;
    const pIdx = acc.orgIndex === 0 ? (pin - 1) % 15 : 15 + ((pin - 1) % 6);
    const projId = uuid('d0000001', pIdx + 1);
    await db.query(
      `INSERT INTO user_pins (id, org_id, owner_account_id, target_kind, target_id, project_id, label_snapshot, sort_order)
       VALUES ($1, $2, $3, 'project', $4, $4, $5, $6) ON CONFLICT DO NOTHING`,
      [uuid('a9000001', pin), org.id, uuid('b0000001', acc.index), projId, STUDIO_PROJECT_NAMES[pIdx]!, pin]
    );
  }

  await addMissingFeedEntries(db);

  return {
    seeded: true,
    counts: {
      organisations: 3,
      accounts: 30,
      projects: 25,
      notes: 200,
      companies: 18,
      contacts: 150,
      pins: 100
    }
  };
}
