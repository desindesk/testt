import { DatabaseHandle, createDatabaseHandle, runMigrations } from '../migrate';

/**
 * Explicit development/test-only fixture builder.
 * Production Organisations MUST start empty (Product §2, §4.2, §7; Phase 00 §18).
 */
export async function seedDevelopmentFixture(db: DatabaseHandle): Promise<{
  orgId: string;
  ownerAccountId: string;
  ownerMembershipId: string;
  memberAccountId: string;
  memberMembershipId: string;
  projectId: string;
}> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development fixtures MUST NEVER run in production');
  }

  const ids = {
    orgId: '11111111-1111-4111-8111-111111111111',
    ownerAccountId: '22222222-2222-4222-8222-222222222221',
    ownerMembershipId: '33333333-3333-4333-8333-333333333331',
    memberAccountId: '22222222-2222-4222-8222-222222222222',
    memberMembershipId: '33333333-3333-4333-8333-333333333332',
    projectId: '44444444-4444-4444-8444-444444444441'
  };

  await db.withTransaction(async (tx) => {
    await tx.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3), ($4, $5, now(), $6)
       ON CONFLICT (id) DO NOTHING`,
      [
        ids.ownerAccountId,
        'owner@studio-north.example',
        'Asha Rao',
        ids.memberAccountId,
        'architect@studio-north.example',
        'Kabir Patel'
      ]
    );

    await tx.query(
      `INSERT INTO organisations (id, display_name, lifecycle, primary_owner_membership_id, entitlement_verified_through)
       VALUES ($1, $2, 'active', $3, now() + interval '30 days')
       ON CONFLICT (id) DO NOTHING`,
      [ids.orgId, 'Studio North (Dev Fixture)', ids.ownerMembershipId]
    );

    await tx.query(
      `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
       VALUES
         ($1, $2, $3, 'owner', 'active', 1),
         ($4, $2, $5, 'member', 'active', 1)
       ON CONFLICT (id) DO NOTHING`,
      [ids.ownerMembershipId, ids.orgId, ids.ownerAccountId, ids.memberMembershipId, ids.memberAccountId]
    );

    await tx.query(
      `INSERT INTO projects (id, org_id, name, lifecycle, creator_membership_id, row_revision)
       VALUES ($1, $2, 'Courtyard Residence (Dev Fixture)', 'active', $3, 1)
       ON CONFLICT (id) DO NOTHING`,
      [ids.projectId, ids.orgId, ids.ownerMembershipId]
    );

    await tx.query(
      `INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level, is_active)
       VALUES ($1, $2, $3, 1, 'edit', true)
       ON CONFLICT (project_id, membership_id, member_generation) DO NOTHING`,
      [ids.orgId, ids.projectId, ids.memberMembershipId]
    );
  });

  return ids;
}

if (require.main === module) {
  (async () => {
    const db = await createDatabaseHandle();
    try {
      await runMigrations(db);
      const result = await seedDevelopmentFixture(db);
      console.info('[db:seed:dev] seeded fixture:', result);
    } finally {
      await db.close();
    }
  })().catch((err) => {
    console.error('[db:seed:dev] failed:', err);
    process.exit(1);
  });
}
