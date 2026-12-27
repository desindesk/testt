import { Body, Controller, Get, Injectable, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import { z } from 'zod';
import {
  DomainError, asBrand, evaluateEffectiveProjectAccess, type AccountId, type MembershipId, type OrgTeamId, type OrganisationId, type ProjectAccessLevel, type ProjectId
} from '@cwos/domain';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { openFiles } from '../../common/files/open-files';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyService } from '../policy/policy.module';

const SetFolderAccess = z.object({ everyone: z.boolean(), membershipIds: z.array(z.string().uuid()).max(200).default([]), teamIds: z.array(z.string().uuid()).max(100).default([]) });
const WindowsPlans = z.object({ connectionIds: z.array(z.string().uuid()).max(200) });
/** `anna`, `STUDIO\anna` or `anna@studio.local`. What Windows itself forbids in a name is refused here too. */
const WindowsAccount = z.object({ account: z.string().trim().max(120).regex(/^(?:[^\\/:*?"<>|[\];=,+@\s]+\\)?[^\\/:*?"<>|[\];=,+@]+(?:@[^\\/:*?"<>|[\];=,+@\s]+)?$/, 'This is not the name of a Windows account.').nullable() });

interface Person { membershipId: string; name: string; level: ProjectAccessLevel | 'none'; teamIds: string[]; windowsAccount: string | null }
interface Lock { path: string; people: Set<string>; teams: Set<string> }
export interface WindowsPlan {
  connectionId: string;
  read: string[];
  change: string[];
  /** Have access here, but nobody has said which Windows account is theirs. */
  missing: string[];
  folders: Array<{ path: string; read: string[]; change: string[] }>;
}

/** How a desktop app hears of a closed folder: it can recognise the folder, but cannot read its name. */
export const closedFolderMark = (connectionId: string, path: string) => crypto.createHash('sha256').update(`${connectionId}/${path.toLowerCase()}`).digest('hex');

/** Which people open a folder of a Project, and the same access for the folder in Windows (owner, 2026-12-27). */
@Injectable()
export class FolderAccessService {
  constructor(private readonly db: DatabaseService, private readonly policy: PolicyService, private readonly auditJobs: AuditJobsService) {}

  /** Everybody in the Organisation, with what the one policy rule gives them in this Project. */
  private async people(auth: AuthenticatedRequestContext, projectId: string): Promise<Person[]> {
    const orgId = this.policy.toActorContext(auth).orgId;
    const [members, grants, links, inTeams] = await Promise.all([
      this.db.query<{ id: string; account_id: string; role: 'member' | 'admin' | 'owner'; generation: string; name: string; windows_account: string | null }>(
        `SELECT m.id, m.account_id, m.role, m.activation_generation::text AS generation, COALESCE(a.display_name, a.canonical_email) AS name, m.windows_account
           FROM memberships m JOIN accounts a ON a.id = m.account_id WHERE m.org_id = $1 AND m.state = 'active' ORDER BY lower(COALESCE(a.display_name, a.canonical_email))`, [orgId]),
      this.db.query<{ membership_id: string; generation: string; level: ProjectAccessLevel }>(
        `SELECT membership_id, member_generation::text AS generation, level FROM project_direct_grants WHERE org_id = $1 AND project_id = $2 AND is_active`, [orgId, projectId]),
      this.db.query<{ team_id: string; level: 'view' | 'edit' }>(
        `SELECT l.team_id, l.level FROM project_linked_teams l JOIN org_teams t ON t.id = l.team_id AND t.archived_at IS NULL WHERE l.org_id = $1 AND l.project_id = $2 AND l.is_active`, [orgId, projectId]),
      this.db.query<{ team_id: string; membership_id: string; generation: string }>(
        `SELECT tm.team_id, tm.membership_id, tm.member_generation::text AS generation FROM team_memberships tm JOIN org_teams t ON t.id = tm.team_id AND t.archived_at IS NULL WHERE tm.org_id = $1 AND tm.is_active`, [orgId])
    ]);
    const org = asBrand<OrganisationId>(orgId), project = asBrand<ProjectId>(projectId);
    const linkedTeams = links.rows.map((l) => ({ projectId: project, orgId: org, teamId: asBrand<OrgTeamId>(l.team_id), teamArchived: false, level: l.level, isActive: true }));
    return members.rows.map((m) => {
      const membershipId = asBrand<MembershipId>(m.id), generation = Number(m.generation);
      const teams = inTeams.rows.filter((t) => t.membership_id === m.id && Number(t.generation) === generation);
      const { level } = evaluateEffectiveProjectAccess({
        actor: { accountId: asBrand<AccountId>(m.account_id), orgId: org, membershipId, role: m.role, membershipState: 'active', activationGeneration: generation, isPrimaryOwner: false, recentlyReauthenticated: false },
        orgLifecycle: 'active', projectId: project, projectOrgId: org, linkedTeams,
        directGrants: grants.rows.filter((g) => g.membership_id === m.id).map((g) => ({ projectId: project, orgId: org, membershipId, memberGeneration: Number(g.generation), level: g.level, isActive: true })),
        teamMemberships: teams.map((t) => ({ orgId: org, teamId: asBrand<OrgTeamId>(t.team_id), membershipId, memberGeneration: generation, isActive: true }))
      });
      return { membershipId: m.id, name: m.name, level, teamIds: teams.map((t) => t.team_id), windowsAccount: m.windows_account };
    });
  }

  private async folder(auth: AuthenticatedRequestContext, inclusionId: string) {
    const actor = this.policy.toActorContext(auth);
    const row = (await this.db.query<{ project_id: string | null; section_scope: string; is_directory: boolean; name: string }>(
      `SELECT si.project_id, si.section_scope, COALESCE(si.is_directory, psi.is_directory) AS is_directory, COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name
         FROM ${openFiles(auth)} si JOIN physical_source_identities psi ON psi.id = si.physical_identity_id WHERE si.id = $1 AND si.org_id = $2`, [inclusionId, actor.orgId])).rows[0];
    if (!row?.project_id || !row.is_directory || !['work_space', 'project_documents', 'project_library'].includes(row.section_scope)) throw new DomainError('NOT_FOUND', 'This folder is no longer listed here.');
    await this.policy.assertProjectAction(null, auth, row.project_id, 'manage_project_access');
    return { projectId: row.project_id, name: row.name, orgId: actor.orgId, accountId: actor.accountId };
  }

  async get(auth: AuthenticatedRequestContext, inclusionId: string) {
    const folder = await this.folder(auth, inclusionId);
    const [people, teams, chosen, locks] = await Promise.all([
      this.people(auth, folder.projectId),
      this.db.query<{ id: string; name: string }>(
        `SELECT t.id, t.name FROM project_linked_teams l JOIN org_teams t ON t.id = l.team_id AND t.archived_at IS NULL WHERE l.project_id = $1 AND l.org_id = $2 AND l.is_active ORDER BY lower(t.name)`, [folder.projectId, folder.orgId]),
      this.db.query<{ membership_id: string | null; team_id: string | null }>(`SELECT p.membership_id, p.team_id FROM folder_lock_people p JOIN folder_locks l ON l.id = p.lock_id WHERE l.inclusion_id = $1`, [inclusionId]),
      this.db.query(`SELECT 1 FROM folder_locks WHERE inclusion_id = $1`, [inclusionId])
    ]);
    const inProject = people.filter((p) => p.level !== 'none');
    return {
      name: folder.name,
      everyone: !locks.rows.length,
      membershipIds: chosen.rows.flatMap((c) => (c.membership_id && inProject.some((p) => p.membershipId === c.membership_id) ? [c.membership_id] : [])),
      teamIds: chosen.rows.flatMap((c) => (c.team_id && teams.rows.some((t) => t.id === c.team_id) ? [c.team_id] : [])),
      always: inProject.filter((p) => p.level === 'full').map((p) => p.name),
      people: inProject.filter((p) => p.level !== 'full').map(({ membershipId, name, level }) => ({ membershipId, name, level })),
      teams: teams.rows
    };
  }

  async set(auth: AuthenticatedRequestContext, inclusionId: string, input: z.infer<typeof SetFolderAccess>) {
    const folder = await this.folder(auth, inclusionId);
    const known = await this.get(auth, inclusionId);
    if (!input.everyone && (input.membershipIds.some((id) => !known.people.some((p) => p.membershipId === id)) || input.teamIds.some((id) => !known.teams.some((t) => t.id === id)))) {
      throw new DomainError('PRECONDITION_FAILED', 'Someone you chose is not in this Project any more. Open this again.');
    }
    await this.db.withTransaction(async (tx) => {
      // Two people who set this at once must not mix their lists.
      await tx.query('SELECT id FROM projects WHERE id = $1 FOR UPDATE', [folder.projectId]);
      await tx.query('DELETE FROM folder_locks WHERE inclusion_id = $1 AND org_id = $2', [inclusionId, folder.orgId]);
      if (!input.everyone) {
        const lockId = crypto.randomUUID();
        await tx.query('INSERT INTO folder_locks (id, org_id, project_id, inclusion_id, created_by_account_id) VALUES ($1, $2, $3, $4, $5)', [lockId, folder.orgId, folder.projectId, inclusionId, folder.accountId]);
        await tx.query(
          `INSERT INTO folder_lock_people (lock_id, membership_id, member_generation) SELECT $1, m.id, m.activation_generation FROM memberships m WHERE m.org_id = $2 AND m.state = 'active' AND m.id = ANY($3::uuid[])`,
          [lockId, folder.orgId, input.membershipIds]);
        await tx.query(`INSERT INTO folder_lock_people (lock_id, team_id) SELECT $1, t.id FROM org_teams t WHERE t.org_id = $2 AND t.archived_at IS NULL AND t.id = ANY($3::uuid[])`, [lockId, folder.orgId, input.teamIds]);
      }
      await this.auditJobs.appendAudit(tx, {
        orgId: folder.orgId, actorAccountId: folder.accountId, targetKind: 'project', targetId: folder.projectId, action: input.everyone ? 'folder_opened_to_project' : 'folder_access_limited',
        metadata: { inclusionId, membershipIds: input.everyone ? [] : input.membershipIds, teamIds: input.everyone ? [] : input.teamIds }
      });
    });
    return this.get(auth, inclusionId);
  }

  /** What the desktop app of this person hides and refuses, also in a folder it can read on its own disk. */
  // The same folder or file can also be registered in another place, and is closed there too.
  async closed(auth: AuthenticatedRequestContext): Promise<{ closed: string[] }> {
    const { membershipId } = this.policy.toActorContext(auth);
    const rows = await this.db.query<{ connection_id: string; path: string }>(
      `SELECT DISTINCT same.connection_id, same.relative_path AS path FROM closed_folders($1) c
         JOIN source_inclusions x ON x.connection_id = c.connection_id AND (x.id = c.inclusion_id OR c.path = '' OR left(x.relative_path, length(c.path) + 1) = c.path || '/')
         JOIN source_inclusions same ON same.physical_identity_id = x.physical_identity_id
        WHERE same.id = c.inclusion_id OR same.connection_id <> c.connection_id`, [membershipId]);
    return { closed: rows.rows.map((row) => closedFolderMark(row.connection_id, row.path)) };
  }

  /** The same access as Windows accounts, for folders whose access this person manages. The rest is left out. */
  async windowsPlans(auth: AuthenticatedRequestContext, connectionIds: string[]): Promise<{ plans: WindowsPlan[] }> {
    const actor = this.policy.toActorContext(auth);
    const roots = await this.db.query<{ connection_id: string; project_id: string | null; section_scope: string; lifecycle: string | null }>(
      `SELECT si.connection_id, si.project_id, si.section_scope, p.lifecycle FROM source_inclusions si JOIN storage_connections sc ON sc.id = si.connection_id AND sc.disconnected_at IS NULL LEFT JOIN projects p ON p.id = si.project_id
        WHERE si.org_id = $1 AND si.connection_id = ANY($2::uuid[]) AND si.is_folder_root AND si.relative_path = '' AND si.disconnected_at IS NULL
          AND si.section_scope IN ('work_space', 'project_documents', 'project_library', 'organisation_library')`, [actor.orgId, connectionIds]);
    const locks = await this.db.query<{ connection_id: string; path: string; people: string[]; teams: string[] }>(
      `SELECT f.connection_id, f.relative_path AS path,
              ARRAY(SELECT p.membership_id::text FROM folder_lock_people p JOIN memberships m ON m.id = p.membership_id AND m.activation_generation = p.member_generation WHERE p.lock_id = l.id) AS people,
              ARRAY(SELECT p.team_id::text FROM folder_lock_people p WHERE p.lock_id = l.id AND p.team_id IS NOT NULL) AS teams
         FROM folder_locks l JOIN source_inclusions f ON f.id = l.inclusion_id AND NOT f.gone_from_storage WHERE l.org_id = $1 AND f.connection_id = ANY($2::uuid[]) ORDER BY f.relative_path`, [actor.orgId, connectionIds]);
    const known = new Map<string, Promise<Person[]>>();
    const plans: WindowsPlan[] = [];
    for (const root of roots.rows) {
      try {
        if (root.project_id) await this.policy.assertProjectAction(null, auth, root.project_id, 'manage_project_access');
        else this.policy.assertOrgAction(auth, actor.orgId, 'manage_org_library');
      } catch { continue; }
      // The Library is read by everyone and changed by Admins and Owners.
      const key = root.project_id ?? '00000000-0000-0000-0000-000000000000';
      if (!known.has(key)) known.set(key, this.people(auth, key));
      let people = (await known.get(key)!).map((p) => (root.project_id || p.level === 'full' ? p : { ...p, level: 'view' as const })).filter((p) => p.level !== 'none');
      if (root.lifecycle && root.lifecycle !== 'active') people = people.map((p) => ({ ...p, level: 'view' as const }));
      const here: Lock[] = locks.rows.filter((l) => l.connection_id === root.connection_id).map((l) => ({ path: l.path, people: new Set(l.people), teams: new Set(l.teams) }));
      const accounts = (list: Person[]) => {
        const change = [...new Set(list.filter((p) => p.level !== 'view').flatMap((p) => p.windowsAccount ?? []))];
        return { change, read: [...new Set(list.filter((p) => p.level === 'view').flatMap((p) => p.windowsAccount ?? []))].filter((name) => !change.includes(name)) };
      };
      const mayOpen = (person: Person, path: string) => here.filter((l) => l.path === '' || l.path === path || path.startsWith(`${l.path}/`))
        .every((l) => person.level === 'full' || l.people.has(person.membershipId) || person.teamIds.some((id) => l.teams.has(id)));
      plans.push({
        connectionId: root.connection_id, ...accounts(people.filter((p) => mayOpen(p, ''))), missing: people.filter((p) => !p.windowsAccount).map((p) => p.name),
        folders: here.filter((l) => l.path !== '').map((l) => ({ path: l.path, ...accounts(people.filter((p) => mayOpen(p, l.path))) }))
      });
    }
    return { plans };
  }

  async windowsAccounts(auth: AuthenticatedRequestContext): Promise<{ accounts: Record<string, string> }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_members');
    const rows = await this.db.query<{ id: string; windows_account: string }>(`SELECT id, windows_account FROM memberships WHERE org_id = $1 AND state = 'active' AND windows_account IS NOT NULL`, [actor.orgId]);
    return { accounts: Object.fromEntries(rows.rows.map((row) => [row.id, row.windows_account])) };
  }

  async setWindowsAccount(auth: AuthenticatedRequestContext, membershipId: string, account: string | null) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_members');
    await this.db.withTransaction(async (tx) => {
      const taken = account ? await tx.query(`SELECT 1 FROM memberships WHERE org_id = $1 AND state = 'active' AND id <> $2 AND lower(windows_account) = lower($3)`, [actor.orgId, membershipId, account]) : null;
      if (taken?.rows.length) throw new DomainError('CONFLICT', 'Another person already has this Windows account. Each person needs their own.');
      const changed = await tx.query(`UPDATE memberships SET windows_account = $3 WHERE id = $2 AND org_id = $1 AND state = 'active' RETURNING id`, [actor.orgId, membershipId, account]);
      if (!changed.rows.length) throw new DomainError('NOT_FOUND', 'This person is not in your Organisation any more.');
      await this.auditJobs.appendAudit(tx, { orgId: actor.orgId, actorAccountId: actor.accountId, targetKind: 'membership', targetId: membershipId, action: 'windows_account_set', metadata: { set: account !== null } });
    });
    return { membershipId, account };
  }
}

@Controller('v1/sources')
@UseGuards(AuthContextGuard)
export class FolderAccessController {
  constructor(private readonly access: FolderAccessService) {}

  @Get('closed-folders')
  closed(@CurrentAuth() auth: AuthenticatedRequestContext) { return this.access.closed(auth); }

  @Get('inclusions/:inclusionId/access')
  get(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('inclusionId', ParseUUIDPipe) id: string) { return this.access.get(auth, id); }

  @Put('inclusions/:inclusionId/access')
  set(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('inclusionId', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(SetFolderAccess)) body: z.infer<typeof SetFolderAccess>) { return this.access.set(auth, id, body); }

  @Post('windows-plans')
  plans(@CurrentAuth() auth: AuthenticatedRequestContext, @Body(new ZodValidationPipe(WindowsPlans)) body: z.infer<typeof WindowsPlans>) { return this.access.windowsPlans(auth, body.connectionIds); }

  @Get('windows-accounts')
  accounts(@CurrentAuth() auth: AuthenticatedRequestContext) { return this.access.windowsAccounts(auth); }

  @Put('windows-accounts/:membershipId')
  account(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('membershipId', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(WindowsAccount)) body: z.infer<typeof WindowsAccount>) { return this.access.setWindowsAccount(auth, id, body.account); }
}
