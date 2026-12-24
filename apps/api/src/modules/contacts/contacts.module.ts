import crypto from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import {
  AddProjectContactRequest,
  AddProjectContactRequestSchema,
  CreateCompanyContactRequest,
  CreateCompanyContactRequestSchema,
  CreatePersonContactRequest,
  CreatePersonContactRequestSchema,
  FlagDuplicateContactRequest,
  FlagDuplicateContactRequestSchema,
  MergeContactsRequest,
  MergeContactsRequestSchema,
  UpdateCompanyContactRequest,
  UpdateCompanyContactRequestSchema,
  UpdatePersonContactRequest,
  UpdatePersonContactRequestSchema,
  UpdateProjectContactRoleRequest,
  UpdateProjectContactRoleRequestSchema
} from '@cwos/api-contracts';
import {
  ContactLifecycle,
  DomainError,
  evaluateContactArchiveEligibility,
  evaluateContactPermanentDeleteEligibility,
  evaluatePersonMergeEligibility
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

@Injectable()
export class ContactsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  private assertActiveOrgMember(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    if (auth.activeMembership?.orgLifecycle !== 'active') {
      throw new DomainError(
        'RESTRICTED_READ_ONLY',
        'Contact mutations are unavailable while this organisation is read-only'
      );
    }
    return actor;
  }

  private async listAuthorisedDirectProjects(
    auth: AuthenticatedRequestContext,
    contactKind: 'person' | 'company',
    contactId: string
  ) {
    const actor = this.policy.toActorContext(auth);
    const col = contactKind === 'person' ? 'person_contact_id' : 'company_contact_id';
    const res = await this.db.query<{
      association_id: string;
      project_id: string;
      project_name: string;
      project_role: string;
    }>(
      `SELECT pc.id AS association_id, pc.project_id, p.name AS project_name, pc.project_role
         FROM project_contacts pc
         JOIN projects p ON p.id = pc.project_id AND p.org_id = pc.org_id
        WHERE pc.org_id = $1
          AND pc.${col} = $2
          AND p.lifecycle <> 'trashed'
        ORDER BY lower(p.name) ASC`,
      [actor.orgId, contactId]
    );

    const authorised: Array<{
      associationId: string;
      projectId: string;
      projectName: string;
      projectRole: string;
    }> = [];
    for (const row of res.rows) {
      const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(
        null,
        auth,
        row.project_id
      );
      if (effective.level !== 'none' && projectLifecycle !== 'trashed') {
        authorised.push({
          associationId: row.association_id,
          projectId: row.project_id,
          projectName: row.project_name,
          projectRole: row.project_role
        });
      }
    }
    return authorised;
  }

  // =========================================================================
  // PERSON CONTACTS
  // =========================================================================

  async listPeople(
    auth: AuthenticatedRequestContext,
    lifecycle: ContactLifecycle = 'active',
    query?: string
  ) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    const q = query?.trim() ?? '';

    const res = await this.db.query<{
      id: string;
      name: string;
      designation: string;
      company_id: string | null;
      company_name: string | null;
      company_lifecycle: ContactLifecycle | null;
      emails: string[];
      phones: string[];
      lifecycle: ContactLifecycle;
      row_revision: string;
    }>(
      `SELECT p.id, p.name, p.designation, p.company_id,
              c.name AS company_name, c.lifecycle AS company_lifecycle,
              p.emails, p.phones, p.lifecycle, p.row_revision::text
         FROM person_contacts p
         LEFT JOIN company_contacts c ON c.id = p.company_id AND c.org_id = p.org_id
        WHERE p.org_id = $1
          AND p.lifecycle = $2
          AND (
            $3 = ''
            OR p.name ILIKE '%' || $3 || '%'
            OR p.designation ILIKE '%' || $3 || '%'
            OR coalesce(c.name, '') ILIKE '%' || $3 || '%'
            OR p.emails::text ILIKE '%' || $3 || '%'
          )
        ORDER BY lower(p.name) ASC, p.created_at ASC`,
      [actor.orgId, lifecycle, q]
    );

    return {
      people: res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        designation: r.designation,
        companyId: r.company_id,
        companyName: r.company_name,
        companyLifecycle: r.company_lifecycle,
        emails: Array.isArray(r.emails) ? r.emails : [],
        phones: Array.isArray(r.phones) ? r.phones : [],
        lifecycle: r.lifecycle,
        rowRevision: Number(r.row_revision)
      }))
    };
  }

  async getPersonDetails(auth: AuthenticatedRequestContext, personId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');

    const res = await this.db.query<{
      id: string;
      name: string;
      designation: string;
      company_id: string | null;
      company_name: string | null;
      company_lifecycle: ContactLifecycle | null;
      emails: string[];
      phones: string[];
      lifecycle: ContactLifecycle;
      archived_at: string | null;
      row_revision: string;
      updated_at: string;
    }>(
      `SELECT p.id, p.name, p.designation, p.company_id,
              c.name AS company_name, c.lifecycle AS company_lifecycle,
              p.emails, p.phones, p.lifecycle, p.archived_at::text,
              p.row_revision::text, p.updated_at::text
         FROM person_contacts p
         LEFT JOIN company_contacts c ON c.id = p.company_id AND c.org_id = p.org_id
        WHERE p.id = $1 AND p.org_id = $2`,
      [personId, actor.orgId]
    );
    const r = res.rows[0];
    if (!r) throw new DomainError('NOT_FOUND', 'Person Contact not found');

    const projectsAssociated = await this.listAuthorisedDirectProjects(auth, 'person', personId);
    const totalLinkRes = await this.db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM project_contacts WHERE org_id = $1 AND person_contact_id = $2`,
      [actor.orgId, personId]
    );

    return {
      person: {
        id: r.id,
        name: r.name,
        designation: r.designation,
        companyId: r.company_id,
        companyName: r.company_name,
        companyLifecycle: r.company_lifecycle,
        emails: Array.isArray(r.emails) ? r.emails : [],
        phones: Array.isArray(r.phones) ? r.phones : [],
        lifecycle: r.lifecycle,
        archivedAt: r.archived_at,
        rowRevision: Number(r.row_revision),
        updatedAt: r.updated_at
      },
      projectsAssociated,
      totalDirectProjectLinks: Number(totalLinkRes.rows[0]?.count ?? '0')
    };
  }

  /**
   * Atomically creates a Person Contact, optional provisional Company, and optional direct Project association.
   * Cancelling on the client creates nothing; any failure rolls back the entire transaction.
   */
  async createPerson(auth: AuthenticatedRequestContext, input: CreatePersonContactRequest) {
    const actor = this.assertActiveOrgMember(auth);

    return this.db.withTransaction(async (tx) => {
      if (input.addToProject) {
        await this.policy.assertProjectAction(tx, auth, input.addToProject.projectId, 'edit_content');
      }

      let resolvedCompanyId: string | null = input.companyId ?? null;
      let resolvedCompanyName: string | null = null;
      let createdCompanyId: string | null = null;

      if (input.provisionalCompany) {
        createdCompanyId = crypto.randomUUID();
        resolvedCompanyId = createdCompanyId;
        resolvedCompanyName = input.provisionalCompany.name.trim();
        await tx.query(
          `INSERT INTO company_contacts (
             id, org_id, name, description, website, general_email, phone, address, updated_by_account_id
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            createdCompanyId,
            actor.orgId,
            resolvedCompanyName,
            input.provisionalCompany.description ?? '',
            input.provisionalCompany.website ?? '',
            input.provisionalCompany.generalEmail ?? '',
            input.provisionalCompany.phone ?? '',
            input.provisionalCompany.address ?? '',
            actor.accountId
          ]
        );
      } else if (resolvedCompanyId) {
        const compRes = await tx.query<{ id: string; name: string; lifecycle: ContactLifecycle }>(
          `SELECT id, name, lifecycle FROM company_contacts WHERE id = $1 AND org_id = $2`,
          [resolvedCompanyId, actor.orgId]
        );
        const comp = compRes.rows[0];
        if (!comp) throw new DomainError('NOT_FOUND', 'Selected Company Contact not found');
        if (comp.lifecycle === 'archived') {
          throw new DomainError(
            'CONFLICT',
            'Archived Company must be restored before associating a new Person Contact'
          );
        }
        resolvedCompanyName = comp.name;
      }

      const personId = crypto.randomUUID();
      const cleanEmails = input.emails.map((e) => e.trim()).filter(Boolean);
      const cleanPhones = input.phones.map((p) => p.trim()).filter(Boolean);

      await tx.query(
        `INSERT INTO person_contacts (
           id, org_id, name, designation, company_id, emails, phones, updated_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
        [
          personId,
          actor.orgId,
          input.name.trim(),
          input.designation.trim(),
          resolvedCompanyId,
          JSON.stringify(cleanEmails),
          JSON.stringify(cleanPhones),
          actor.accountId
        ]
      );

      let projectAssociationId: string | null = null;
      if (input.addToProject) {
        projectAssociationId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO project_contacts (
             id, org_id, project_id, contact_kind, person_contact_id, project_role, created_by_account_id
           ) VALUES ($1, $2, $3, 'person', $4, $5, $6)`,
          [
            projectAssociationId,
            actor.orgId,
            input.addToProject.projectId,
            personId,
            input.addToProject.projectRole.trim(),
            actor.accountId
          ]
        );
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'person_contact',
        targetId: personId,
        action: 'person_contact_created',
        metadata: { createdCompanyId, projectAssociationId }
      });

      return {
        person: {
          id: personId,
          name: input.name.trim(),
          designation: input.designation.trim(),
          companyId: resolvedCompanyId,
          companyName: resolvedCompanyName,
          companyLifecycle: resolvedCompanyId ? ('active' as const) : null,
          emails: cleanEmails,
          phones: cleanPhones,
          lifecycle: 'active' as const,
          rowRevision: 1
        },
        createdCompanyId,
        projectAssociationId
      };
    });
  }

  async updatePerson(
    auth: AuthenticatedRequestContext,
    personId: string,
    input: UpdatePersonContactRequest
  ) {
    const actor = this.assertActiveOrgMember(auth);

    return this.db.withTransaction(async (tx) => {
      const curRes = await tx.query<{
        id: string;
        name: string;
        designation: string;
        company_id: string | null;
        emails: string[];
        phones: string[];
        lifecycle: ContactLifecycle;
        row_revision: string;
      }>(
        `SELECT id, name, designation, company_id, emails, phones, lifecycle, row_revision::text
           FROM person_contacts WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [personId, actor.orgId]
      );
      const cur = curRes.rows[0];
      if (!cur) throw new DomainError('NOT_FOUND', 'Person Contact not found');

      const curRev = Number(cur.row_revision);
      if (input.expectedRevision !== curRev) {
        throw new DomainError('CONFLICT', 'Person Contact was updated concurrently; refresh and retry');
      }

      const nextCompanyId = input.companyId !== undefined ? input.companyId : cur.company_id;
      let companyName: string | null = null;
      let companyLifecycle: ContactLifecycle | null = null;
      if (nextCompanyId) {
        const compRes = await tx.query<{ id: string; name: string; lifecycle: ContactLifecycle }>(
          `SELECT id, name, lifecycle FROM company_contacts WHERE id = $1 AND org_id = $2`,
          [nextCompanyId, actor.orgId]
        );
        const comp = compRes.rows[0];
        if (!comp) throw new DomainError('NOT_FOUND', 'Selected Company Contact not found');
        // Allow keeping existing archived company, but block switching to a NEW archived company
        if (nextCompanyId !== cur.company_id && comp.lifecycle === 'archived') {
          throw new DomainError('CONFLICT', 'Restore an archived Company before linking it to a Person');
        }
        companyName = comp.name;
        companyLifecycle = comp.lifecycle;
      }

      const nextName = input.name !== undefined ? input.name.trim() : cur.name;
      const nextDesignation = input.designation !== undefined ? input.designation.trim() : cur.designation;
      const nextEmails =
        input.emails !== undefined ? input.emails.map((e) => e.trim()).filter(Boolean) : cur.emails;
      const nextPhones =
        input.phones !== undefined ? input.phones.map((p) => p.trim()).filter(Boolean) : cur.phones;
      const nextRev = curRev + 1;

      // Editing an archived Contact NEVER auto-restores it (UX §37.1)
      await tx.query(
        `UPDATE person_contacts
            SET name = $1, designation = $2, company_id = $3, emails = $4::jsonb, phones = $5::jsonb,
                row_revision = $6, updated_by_account_id = $7, updated_at = now()
          WHERE id = $8 AND org_id = $9`,
        [
          nextName,
          nextDesignation,
          nextCompanyId,
          JSON.stringify(nextEmails),
          JSON.stringify(nextPhones),
          nextRev,
          actor.accountId,
          personId,
          actor.orgId
        ]
      );

      return {
        id: personId,
        name: nextName,
        designation: nextDesignation,
        companyId: nextCompanyId,
        companyName,
        companyLifecycle,
        emails: nextEmails,
        phones: nextPhones,
        lifecycle: cur.lifecycle,
        rowRevision: nextRev
      };
    });
  }

  async archivePerson(auth: AuthenticatedRequestContext, personId: string) {
    const actor = this.assertActiveOrgMember(auth);
    return this.db.withTransaction(async (tx) => {
      const cur = await tx.query<{ id: string }>(
        `SELECT id FROM person_contacts WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [personId, actor.orgId]
      );
      if (cur.rows.length === 0) throw new DomainError('NOT_FOUND', 'Person Contact not found');

      const linkCountRes = await tx.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM project_contacts WHERE org_id = $1 AND person_contact_id = $2`,
        [actor.orgId, personId]
      );
      const elig = evaluateContactArchiveEligibility({
        actorRole: actor.role,
        contactKind: 'person',
        directProjectLinkCount: Number(linkCountRes.rows[0]?.count ?? '0')
      });
      if (!elig.allowed) {
        throw new DomainError('FORBIDDEN', elig.reason);
      }

      await tx.query(
        `UPDATE person_contacts SET lifecycle = 'archived', archived_at = now(), updated_by_account_id = $1, updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [actor.accountId, personId, actor.orgId]
      );
      return { id: personId, lifecycle: 'archived' as const };
    });
  }

  async restorePerson(auth: AuthenticatedRequestContext, personId: string) {
    const actor = this.assertActiveOrgMember(auth);
    const updated = await this.db.query<{ id: string }>(
      `UPDATE person_contacts SET lifecycle = 'active', archived_at = NULL, updated_by_account_id = $1, updated_at = now()
        WHERE id = $2 AND org_id = $3 RETURNING id`,
      [actor.accountId, personId, actor.orgId]
    );
    if (updated.rows.length === 0) throw new DomainError('NOT_FOUND', 'Person Contact not found');
    return { id: personId, lifecycle: 'active' as const };
  }

  async deletePersonPermanently(auth: AuthenticatedRequestContext, personId: string) {
    const actor = this.assertActiveOrgMember(auth);
    return this.db.withTransaction(async (tx) => {
      const cur = await tx.query<{ id: string }>(
        `SELECT id FROM person_contacts WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [personId, actor.orgId]
      );
      if (cur.rows.length === 0) throw new DomainError('NOT_FOUND', 'Person Contact not found');

      const linkCountRes = await tx.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM project_contacts WHERE org_id = $1 AND person_contact_id = $2`,
        [actor.orgId, personId]
      );
      const elig = evaluateContactPermanentDeleteEligibility({
        actorRole: actor.role,
        contactKind: 'person',
        directProjectLinkCount: Number(linkCountRes.rows[0]?.count ?? '0')
      });
      if (!elig.allowed) {
        throw new DomainError('FORBIDDEN', elig.reason);
      }

      await tx.query(`DELETE FROM person_contacts WHERE id = $1 AND org_id = $2`, [personId, actor.orgId]);
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'person_contact',
        targetId: personId,
        action: 'person_contact_permanently_deleted'
      });
      return { deletedId: personId };
    });
  }

  // =========================================================================
  // COMPANY CONTACTS
  // =========================================================================

  async listCompanies(
    auth: AuthenticatedRequestContext,
    lifecycle: ContactLifecycle = 'active',
    query?: string
  ) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    const q = query?.trim() ?? '';

    const res = await this.db.query<{
      id: string;
      name: string;
      description: string;
      website: string;
      general_email: string;
      phone: string;
      address: string;
      lifecycle: ContactLifecycle;
      row_revision: string;
    }>(
      `SELECT id, name, description, website, general_email, phone, address, lifecycle, row_revision::text
         FROM company_contacts
        WHERE org_id = $1
          AND lifecycle = $2
          AND (
            $3 = ''
            OR name ILIKE '%' || $3 || '%'
            OR website ILIKE '%' || $3 || '%'
            OR general_email ILIKE '%' || $3 || '%'
          )
        ORDER BY lower(name) ASC, created_at ASC`,
      [actor.orgId, lifecycle, q]
    );

    return {
      companies: res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        website: r.website,
        generalEmail: r.general_email,
        phone: r.phone,
        address: r.address,
        lifecycle: r.lifecycle,
        rowRevision: Number(r.row_revision)
      }))
    };
  }

  async getCompanyDetails(auth: AuthenticatedRequestContext, companyId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');

    const res = await this.db.query<{
      id: string;
      name: string;
      description: string;
      website: string;
      general_email: string;
      phone: string;
      address: string;
      lifecycle: ContactLifecycle;
      archived_at: string | null;
      row_revision: string;
      updated_at: string;
    }>(
      `SELECT id, name, description, website, general_email, phone, address, lifecycle,
              archived_at::text, row_revision::text, updated_at::text
         FROM company_contacts
        WHERE id = $1 AND org_id = $2`,
      [companyId, actor.orgId]
    );
    const r = res.rows[0];
    if (!r) throw new DomainError('NOT_FOUND', 'Company Contact not found');

    const linkedPeopleRes = await this.db.query<{
      id: string;
      name: string;
      designation: string;
      lifecycle: ContactLifecycle;
    }>(
      `SELECT id, name, designation, lifecycle
         FROM person_contacts
        WHERE org_id = $1 AND company_id = $2
        ORDER BY lower(name) ASC`,
      [actor.orgId, companyId]
    );

    const projectsAssociated = await this.listAuthorisedDirectProjects(auth, 'company', companyId);
    const totalLinkRes = await this.db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM project_contacts WHERE org_id = $1 AND company_contact_id = $2`,
      [actor.orgId, companyId]
    );

    return {
      company: {
        id: r.id,
        name: r.name,
        description: r.description,
        website: r.website,
        generalEmail: r.general_email,
        phone: r.phone,
        address: r.address,
        lifecycle: r.lifecycle,
        archivedAt: r.archived_at,
        rowRevision: Number(r.row_revision),
        updatedAt: r.updated_at
      },
      linkedPeople: linkedPeopleRes.rows,
      projectsAssociated,
      totalDirectProjectLinks: Number(totalLinkRes.rows[0]?.count ?? '0')
    };
  }

  async createCompany(auth: AuthenticatedRequestContext, input: CreateCompanyContactRequest) {
    const actor = this.assertActiveOrgMember(auth);

    return this.db.withTransaction(async (tx) => {
      if (input.addToProject) {
        await this.policy.assertProjectAction(tx, auth, input.addToProject.projectId, 'edit_content');
      }

      const companyId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO company_contacts (
           id, org_id, name, description, website, general_email, phone, address, updated_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          companyId,
          actor.orgId,
          input.name.trim(),
          input.description.trim(),
          input.website.trim(),
          input.generalEmail.trim(),
          input.phone.trim(),
          input.address.trim(),
          actor.accountId
        ]
      );

      let projectAssociationId: string | null = null;
      if (input.addToProject) {
        projectAssociationId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO project_contacts (
             id, org_id, project_id, contact_kind, company_contact_id, project_role, created_by_account_id
           ) VALUES ($1, $2, $3, 'company', $4, $5, $6)`,
          [
            projectAssociationId,
            actor.orgId,
            input.addToProject.projectId,
            companyId,
            input.addToProject.projectRole.trim(),
            actor.accountId
          ]
        );
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'company_contact',
        targetId: companyId,
        action: 'company_contact_created',
        metadata: { projectAssociationId }
      });

      return {
        company: {
          id: companyId,
          name: input.name.trim(),
          description: input.description.trim(),
          website: input.website.trim(),
          generalEmail: input.generalEmail.trim(),
          phone: input.phone.trim(),
          address: input.address.trim(),
          lifecycle: 'active' as const,
          rowRevision: 1
        },
        projectAssociationId
      };
    });
  }

  async updateCompany(
    auth: AuthenticatedRequestContext,
    companyId: string,
    input: UpdateCompanyContactRequest
  ) {
    const actor = this.assertActiveOrgMember(auth);

    return this.db.withTransaction(async (tx) => {
      const curRes = await tx.query<{
        id: string;
        name: string;
        description: string;
        website: string;
        general_email: string;
        phone: string;
        address: string;
        lifecycle: ContactLifecycle;
        row_revision: string;
      }>(
        `SELECT id, name, description, website, general_email, phone, address, lifecycle, row_revision::text
           FROM company_contacts WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [companyId, actor.orgId]
      );
      const cur = curRes.rows[0];
      if (!cur) throw new DomainError('NOT_FOUND', 'Company Contact not found');

      const curRev = Number(cur.row_revision);
      if (input.expectedRevision !== curRev) {
        throw new DomainError('CONFLICT', 'Company Contact was updated concurrently; refresh and retry');
      }

      const nextName = input.name !== undefined ? input.name.trim() : cur.name;
      const nextDesc = input.description !== undefined ? input.description.trim() : cur.description;
      const nextWeb = input.website !== undefined ? input.website.trim() : cur.website;
      const nextEmail = input.generalEmail !== undefined ? input.generalEmail.trim() : cur.general_email;
      const nextPhone = input.phone !== undefined ? input.phone.trim() : cur.phone;
      const nextAddr = input.address !== undefined ? input.address.trim() : cur.address;
      const nextRev = curRev + 1;

      await tx.query(
        `UPDATE company_contacts
            SET name = $1, description = $2, website = $3, general_email = $4, phone = $5, address = $6,
                row_revision = $7, updated_by_account_id = $8, updated_at = now()
          WHERE id = $9 AND org_id = $10`,
        [nextName, nextDesc, nextWeb, nextEmail, nextPhone, nextAddr, nextRev, actor.accountId, companyId, actor.orgId]
      );

      return {
        id: companyId,
        name: nextName,
        description: nextDesc,
        website: nextWeb,
        generalEmail: nextEmail,
        phone: nextPhone,
        address: nextAddr,
        lifecycle: cur.lifecycle,
        rowRevision: nextRev
      };
    });
  }

  async archiveCompany(auth: AuthenticatedRequestContext, companyId: string) {
    const actor = this.assertActiveOrgMember(auth);
    return this.db.withTransaction(async (tx) => {
      const cur = await tx.query<{ id: string }>(
        `SELECT id FROM company_contacts WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [companyId, actor.orgId]
      );
      if (cur.rows.length === 0) throw new DomainError('NOT_FOUND', 'Company Contact not found');

      const [projLinks, linkedPeople] = await Promise.all([
        tx.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM project_contacts WHERE org_id = $1 AND company_contact_id = $2`,
          [actor.orgId, companyId]
        ),
        tx.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM person_contacts WHERE org_id = $1 AND company_id = $2`,
          [actor.orgId, companyId]
        )
      ]);

      const elig = evaluateContactArchiveEligibility({
        actorRole: actor.role,
        contactKind: 'company',
        directProjectLinkCount: Number(projLinks.rows[0]?.count ?? '0'),
        linkedPeopleCount: Number(linkedPeople.rows[0]?.count ?? '0')
      });
      if (!elig.allowed) {
        throw new DomainError('FORBIDDEN', elig.reason);
      }

      // Archiving a Company NEVER archives its linked People (UX §37.4)
      await tx.query(
        `UPDATE company_contacts SET lifecycle = 'archived', archived_at = now(), updated_by_account_id = $1, updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [actor.accountId, companyId, actor.orgId]
      );
      return { id: companyId, lifecycle: 'archived' as const };
    });
  }

  async restoreCompany(auth: AuthenticatedRequestContext, companyId: string) {
    const actor = this.assertActiveOrgMember(auth);
    const updated = await this.db.query<{ id: string }>(
      `UPDATE company_contacts SET lifecycle = 'active', archived_at = NULL, updated_by_account_id = $1, updated_at = now()
        WHERE id = $2 AND org_id = $3 RETURNING id`,
      [actor.accountId, companyId, actor.orgId]
    );
    if (updated.rows.length === 0) throw new DomainError('NOT_FOUND', 'Company Contact not found');
    return { id: companyId, lifecycle: 'active' as const };
  }

  async deleteCompanyPermanently(auth: AuthenticatedRequestContext, companyId: string) {
    const actor = this.assertActiveOrgMember(auth);
    return this.db.withTransaction(async (tx) => {
      const cur = await tx.query<{ id: string }>(
        `SELECT id FROM company_contacts WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [companyId, actor.orgId]
      );
      if (cur.rows.length === 0) throw new DomainError('NOT_FOUND', 'Company Contact not found');

      const [projLinks, linkedPeople] = await Promise.all([
        tx.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM project_contacts WHERE org_id = $1 AND company_contact_id = $2`,
          [actor.orgId, companyId]
        ),
        tx.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM person_contacts WHERE org_id = $1 AND company_id = $2`,
          [actor.orgId, companyId]
        )
      ]);

      const elig = evaluateContactPermanentDeleteEligibility({
        actorRole: actor.role,
        contactKind: 'company',
        directProjectLinkCount: Number(projLinks.rows[0]?.count ?? '0'),
        linkedPeopleCount: Number(linkedPeople.rows[0]?.count ?? '0')
      });
      if (!elig.allowed) {
        throw new DomainError('FORBIDDEN', elig.reason);
      }

      await tx.query(`DELETE FROM company_contacts WHERE id = $1 AND org_id = $2`, [companyId, actor.orgId]);
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'company_contact',
        targetId: companyId,
        action: 'company_contact_permanently_deleted'
      });
      return { deletedId: companyId };
    });
  }

  // =========================================================================
  // DUPLICATE FLAGGING & OWNER/ADMIN MERGES
  // =========================================================================

  async flagDuplicate(auth: AuthenticatedRequestContext, input: FlagDuplicateContactRequest) {
    const actor = this.assertActiveOrgMember(auth);
    if (input.primaryContactId === input.duplicateContactId) {
      throw new DomainError('VALIDATION_ERROR', 'Select two distinct Contacts to flag as duplicates');
    }
    const table = input.contactKind === 'person' ? 'person_contacts' : 'company_contacts';
    const known = await this.db.query(`SELECT id FROM ${table} WHERE org_id = $1 AND id IN ($2, $3)`, [actor.orgId, input.primaryContactId, input.duplicateContactId]);
    if (known.rows.length !== 2) throw new DomainError('NOT_FOUND', 'One of these Contacts no longer exists');
    const open = await this.db.query<{ id: string }>(
      `SELECT id FROM contact_duplicate_flags WHERE org_id = $1 AND status = 'open' AND contact_kind = $4
          AND ((primary_contact_id = $2 AND duplicate_contact_id = $3) OR (primary_contact_id = $3 AND duplicate_contact_id = $2))`,
      [actor.orgId, input.primaryContactId, input.duplicateContactId, input.contactKind]);
    if (open.rows[0]) return { id: open.rows[0].id, status: 'open' as const };
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO contact_duplicate_flags (
         id, org_id, contact_kind, primary_contact_id, duplicate_contact_id, reason, flagged_by_account_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, actor.orgId, input.contactKind, input.primaryContactId, input.duplicateContactId, input.reason, actor.accountId]
    );
    return { id, status: 'open' as const };
  }

  async listDuplicateFlags(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    const res = await this.db.query<{
      id: string;
      contact_kind: 'person' | 'company';
      primary_contact_id: string;
      duplicate_contact_id: string;
      reason: string;
      status: string;
      created_at: string;
    }>(
      `SELECT id, contact_kind, primary_contact_id, duplicate_contact_id, reason, status, created_at::text
         FROM contact_duplicate_flags
        WHERE org_id = $1 AND status = 'open'
        ORDER BY created_at DESC`,
      [actor.orgId]
    );
    return { flags: res.rows };
  }

  async dismissDuplicateFlag(auth: AuthenticatedRequestContext, flagId: string) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.role !== 'owner' && actor.role !== 'admin') throw new DomainError('FORBIDDEN', 'Only an Owner or Admin can close this');
    await this.db.query(
      `UPDATE contact_duplicate_flags SET status = 'dismissed', resolved_by_account_id = $1, resolved_at = now() WHERE id = $2 AND org_id = $3 AND status = 'open'`,
      [actor.accountId, flagId, actor.orgId]);
    return { id: flagId, status: 'dismissed' as const };
  }

  async mergeContacts(auth: AuthenticatedRequestContext, input: MergeContactsRequest) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.role !== 'owner' && actor.role !== 'admin') {
      throw new DomainError('FORBIDDEN', 'Contact merges are restricted to Organisation Owner or Admin');
    }
    if (input.primaryContactId === input.duplicateContactId) {
      throw new DomainError('VALIDATION_ERROR', 'Cannot merge a Contact with itself');
    }

    return this.db.withTransaction(async (tx) => {
      if (input.contactKind === 'person') {
        const rows = await tx.query<{
          id: string;
          name: string;
          designation: string;
          company_id: string | null;
          emails: string[];
          phones: string[];
        }>(
          `SELECT id, name, designation, company_id, emails, phones
             FROM person_contacts WHERE org_id = $1 AND id IN ($2, $3) FOR UPDATE`,
          [actor.orgId, input.primaryContactId, input.duplicateContactId]
        );
        const primary = rows.rows.find((r) => r.id === input.primaryContactId);
        const dup = rows.rows.find((r) => r.id === input.duplicateContactId);
        if (!primary || !dup) throw new DomainError('NOT_FOUND', 'One or both Person Contacts not found');

        const elig = evaluatePersonMergeEligibility({
          actorRole: actor.role,
          primary: { id: primary.id, companyId: primary.company_id },
          duplicate: { id: dup.id, companyId: dup.company_id }
        });
        if (!elig.allowed) {
          throw new DomainError('FORBIDDEN', elig.reason);
        }

        // Merge emails/phones deduplicated + apply explicit field overrides
        const mergedEmails = Array.from(new Set([...(primary.emails ?? []), ...(dup.emails ?? [])]));
        const mergedPhones = Array.from(new Set([...(primary.phones ?? []), ...(dup.phones ?? [])]));
        const mergedDesignation =
          typeof input.resolvedFields.designation === 'string'
            ? input.resolvedFields.designation.trim()
            : primary.designation || dup.designation;
        const mergedName =
          typeof input.resolvedFields.name === 'string' && input.resolvedFields.name.trim()
            ? input.resolvedFields.name.trim()
            : primary.name;

        await tx.query(
          `UPDATE person_contacts
              SET name = $1, designation = $2, emails = $3::jsonb, phones = $4::jsonb,
                  row_revision = row_revision + 1, updated_by_account_id = $5, updated_at = now()
            WHERE id = $6 AND org_id = $7`,
          [mergedName, mergedDesignation, JSON.stringify(mergedEmails), JSON.stringify(mergedPhones), actor.accountId, primary.id, actor.orgId]
        );

        // Reconcile Project associations (handle overlapping Projects cleanly!)
        const dupLinks = await tx.query<{ id: string; project_id: string; project_role: string }>(
          `SELECT id, project_id, project_role FROM project_contacts
            WHERE org_id = $1 AND person_contact_id = $2`,
          [actor.orgId, dup.id]
        );
        for (const link of dupLinks.rows) {
          const existingPrimaryLink = await tx.query<{ id: string; project_role: string }>(
            `SELECT id, project_role FROM project_contacts
              WHERE org_id = $1 AND project_id = $2 AND person_contact_id = $3`,
            [actor.orgId, link.project_id, primary.id]
          );
          if (existingPrimaryLink.rows.length > 0) {
            const resolvedRole =
              input.resolvedProjectRoles[link.project_id] ??
              (existingPrimaryLink.rows[0]!.project_role || link.project_role);
            await tx.query(
              `UPDATE project_contacts SET project_role = $1, updated_at = now() WHERE id = $2`,
              [resolvedRole, existingPrimaryLink.rows[0]!.id]
            );
            await tx.query(`DELETE FROM project_contacts WHERE id = $1`, [link.id]);
          } else {
            await tx.query(
              `UPDATE project_contacts SET person_contact_id = $1, updated_at = now() WHERE id = $2`,
              [primary.id, link.id]
            );
          }
        }

        await tx.query(`UPDATE schedule_external_participants SET contact_person_id = $1 WHERE org_id = $2 AND contact_person_id = $3`, [primary.id, actor.orgId, dup.id]);
        await tx.query(`DELETE FROM person_contacts WHERE id = $1 AND org_id = $2`, [dup.id, actor.orgId]);
      } else {
        // Company merge: preserves all independently linked People (NEVER auto-merges People!)
        const rows = await tx.query<{
          id: string;
          name: string;
          description: string;
          website: string;
          general_email: string;
          phone: string;
          address: string;
        }>(
          `SELECT id, name, description, website, general_email, phone, address
             FROM company_contacts WHERE org_id = $1 AND id IN ($2, $3) FOR UPDATE`,
          [actor.orgId, input.primaryContactId, input.duplicateContactId]
        );
        const primary = rows.rows.find((r) => r.id === input.primaryContactId);
        const dup = rows.rows.find((r) => r.id === input.duplicateContactId);
        if (!primary || !dup) throw new DomainError('NOT_FOUND', 'One or both Company Contacts not found');

        const chosen = (field: string, fallback: string) =>
          typeof input.resolvedFields[field] === 'string' ? (input.resolvedFields[field] as string).trim() : fallback;
        const mergedName = chosen('name', primary.name) || primary.name;
        await tx.query(
          `UPDATE company_contacts
              SET name = $1,
                  description = $2,
                  website = $3,
                  general_email = $4,
                  phone = $5,
                  address = $6,
                  row_revision = row_revision + 1,
                  updated_by_account_id = $7,
                  updated_at = now()
            WHERE id = $8 AND org_id = $9`,
          [
            mergedName,
            chosen('description', primary.description || dup.description),
            chosen('website', primary.website || dup.website),
            chosen('generalEmail', primary.general_email || dup.general_email),
            chosen('phone', primary.phone || dup.phone),
            chosen('address', primary.address || dup.address),
            actor.accountId,
            primary.id,
            actor.orgId
          ]
        );

        // Repoint linked People to primary Company without merging those People
        await tx.query(
          `UPDATE person_contacts SET company_id = $1, updated_at = now()
            WHERE org_id = $2 AND company_id = $3`,
          [primary.id, actor.orgId, dup.id]
        );

        // Reconcile direct Company Project associations
        const dupLinks = await tx.query<{ id: string; project_id: string; project_role: string }>(
          `SELECT id, project_id, project_role FROM project_contacts
            WHERE org_id = $1 AND company_contact_id = $2`,
          [actor.orgId, dup.id]
        );
        for (const link of dupLinks.rows) {
          const existingPrimaryLink = await tx.query<{ id: string; project_role: string }>(
            `SELECT id, project_role FROM project_contacts
              WHERE org_id = $1 AND project_id = $2 AND company_contact_id = $3`,
            [actor.orgId, link.project_id, primary.id]
          );
          if (existingPrimaryLink.rows.length > 0) {
            const resolvedRole =
              input.resolvedProjectRoles[link.project_id] ??
              (existingPrimaryLink.rows[0]!.project_role || link.project_role);
            await tx.query(
              `UPDATE project_contacts SET project_role = $1, updated_at = now() WHERE id = $2`,
              [resolvedRole, existingPrimaryLink.rows[0]!.id]
            );
            await tx.query(`DELETE FROM project_contacts WHERE id = $1`, [link.id]);
          } else {
            await tx.query(
              `UPDATE project_contacts SET company_contact_id = $1, updated_at = now() WHERE id = $2`,
              [primary.id, link.id]
            );
          }
        }

        await tx.query(`DELETE FROM company_contacts WHERE id = $1 AND org_id = $2`, [dup.id, actor.orgId]);
      }

      await tx.query(
        `UPDATE contact_duplicate_flags
            SET status = 'merged', resolved_by_account_id = $1, resolved_at = now()
          WHERE org_id = $2 AND status = 'open'
            AND (
              (primary_contact_id = $3 AND duplicate_contact_id = $4)
              OR (primary_contact_id = $4 AND duplicate_contact_id = $3)
            )`,
        [actor.accountId, actor.orgId, input.primaryContactId, input.duplicateContactId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: `${input.contactKind}_contact`,
        targetId: input.primaryContactId,
        action: 'contact_merged',
        metadata: { mergedDuplicateId: input.duplicateContactId }
      });

      return { mergedIntoId: input.primaryContactId, removedDuplicateId: input.duplicateContactId };
    });
  }

  // =========================================================================
  // PROJECT CONTACTS (Project -> More -> Contacts)
  // =========================================================================

  async listProjectContacts(auth: AuthenticatedRequestContext, projectId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const [peopleRes, companiesRes, rolesRes] = await Promise.all([
      this.db.query<{
        association_id: string;
        person_id: string;
        name: string;
        designation: string;
        company_id: string | null;
        company_name: string | null;
        company_lifecycle: ContactLifecycle | null;
        contact_lifecycle: ContactLifecycle;
        project_role: string;
        phone: string | null;
        email: string | null;
      }>(
        `SELECT pc.id AS association_id, p.id AS person_id, p.name, p.designation,
                p.company_id, c.name AS company_name, c.lifecycle AS company_lifecycle,
                p.lifecycle AS contact_lifecycle, pc.project_role, p.phones->>0 AS phone, p.emails->>0 AS email
           FROM project_contacts pc
           JOIN person_contacts p ON p.id = pc.person_contact_id AND p.org_id = pc.org_id
           LEFT JOIN company_contacts c ON c.id = p.company_id AND c.org_id = p.org_id
          WHERE pc.org_id = $1 AND pc.project_id = $2 AND pc.contact_kind = 'person'
          ORDER BY lower(p.name) ASC`,
        [actor.orgId, projectId]
      ),
      this.db.query<{
        association_id: string;
        company_id: string;
        name: string;
        contact_lifecycle: ContactLifecycle;
        project_role: string;
        phone: string | null;
        email: string | null;
      }>(
        `SELECT pc.id AS association_id, c.id AS company_id, c.name,
                c.lifecycle AS contact_lifecycle, pc.project_role, c.phone, c.general_email AS email
           FROM project_contacts pc
           JOIN company_contacts c ON c.id = pc.company_contact_id AND c.org_id = pc.org_id
          WHERE pc.org_id = $1 AND pc.project_id = $2 AND pc.contact_kind = 'company'
          ORDER BY lower(c.name) ASC`,
        [actor.orgId, projectId]
      ),
      this.db.query<{ project_role: string }>(
        `SELECT DISTINCT project_role FROM project_contacts
          WHERE org_id = $1 AND length(btrim(project_role)) > 0
          ORDER BY project_role ASC LIMIT 50`,
        [actor.orgId]
      )
    ]);

    return {
      people: peopleRes.rows.map((r) => ({
        associationId: r.association_id,
        projectId,
        contactKind: 'person' as const,
        contactId: r.person_id,
        name: r.name,
        projectRole: r.project_role,
        designation: r.designation,
        companyId: r.company_id,
        companyName: r.company_name,
        companyLifecycle: r.company_lifecycle,
        contactLifecycle: r.contact_lifecycle,
        phone: r.phone || undefined,
        email: r.email || undefined
      })),
      companies: companiesRes.rows.map((r) => ({
        associationId: r.association_id,
        projectId,
        contactKind: 'company' as const,
        contactId: r.company_id,
        name: r.name,
        projectRole: r.project_role,
        designation: '',
        companyId: r.company_id,
        companyName: r.name,
        companyLifecycle: r.contact_lifecycle,
        contactLifecycle: r.contact_lifecycle,
        phone: r.phone || undefined,
        email: r.email || undefined
      })),
      roleSuggestions: rolesRes.rows.map((r) => r.project_role)
    };
  }

  async addProjectContact(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: AddProjectContactRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      if (input.contactKind === 'person') {
        const pRes = await tx.query<{ id: string; lifecycle: ContactLifecycle }>(
          `SELECT id, lifecycle FROM person_contacts WHERE id = $1 AND org_id = $2`,
          [input.contactId, actor.orgId]
        );
        const p = pRes.rows[0];
        if (!p) throw new DomainError('NOT_FOUND', 'Person Contact not found');
        if (p.lifecycle === 'archived') {
          throw new DomainError('CONFLICT', 'Restore an archived Person Contact before adding to a Project');
        }
        const dup = await tx.query<{ id: string }>(
          `SELECT id FROM project_contacts WHERE org_id = $1 AND project_id = $2 AND person_contact_id = $3`,
          [actor.orgId, projectId, input.contactId]
        );
        if (dup.rows.length > 0) {
          throw new DomainError('CONFLICT', 'This Person Contact is already associated with this Project');
        }
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO project_contacts (id, org_id, project_id, contact_kind, person_contact_id, project_role, created_by_account_id)
           VALUES ($1, $2, $3, 'person', $4, $5, $6)`,
          [id, actor.orgId, projectId, input.contactId, input.projectRole.trim(), actor.accountId]
        );
        return { associationId: id, projectId, contactKind: 'person' as const, contactId: input.contactId };
      } else {
        const cRes = await tx.query<{ id: string; lifecycle: ContactLifecycle }>(
          `SELECT id, lifecycle FROM company_contacts WHERE id = $1 AND org_id = $2`,
          [input.contactId, actor.orgId]
        );
        const c = cRes.rows[0];
        if (!c) throw new DomainError('NOT_FOUND', 'Company Contact not found');
        if (c.lifecycle === 'archived') {
          throw new DomainError('CONFLICT', 'Restore an archived Company Contact before adding to a Project');
        }
        const dup = await tx.query<{ id: string }>(
          `SELECT id FROM project_contacts WHERE org_id = $1 AND project_id = $2 AND company_contact_id = $3`,
          [actor.orgId, projectId, input.contactId]
        );
        if (dup.rows.length > 0) {
          throw new DomainError('CONFLICT', 'This Company Contact is already associated with this Project');
        }
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO project_contacts (id, org_id, project_id, contact_kind, company_contact_id, project_role, created_by_account_id)
           VALUES ($1, $2, $3, 'company', $4, $5, $6)`,
          [id, actor.orgId, projectId, input.contactId, input.projectRole.trim(), actor.accountId]
        );
        return { associationId: id, projectId, contactKind: 'company' as const, contactId: input.contactId };
      }
    });
  }

  async updateProjectContactRole(
    auth: AuthenticatedRequestContext,
    projectId: string,
    associationId: string,
    input: UpdateProjectContactRoleRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'edit_content');
    const updated = await this.db.query<{ id: string }>(
      `UPDATE project_contacts SET project_role = $1, updated_at = now()
        WHERE id = $2 AND org_id = $3 AND project_id = $4 RETURNING id`,
      [input.projectRole.trim(), associationId, actor.orgId, projectId]
    );
    if (updated.rows.length === 0) throw new DomainError('NOT_FOUND', 'Project Contact association not found');
    return { associationId, projectRole: input.projectRole.trim() };
  }

  async removeProjectContact(
    auth: AuthenticatedRequestContext,
    projectId: string,
    associationId: string
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'edit_content');
    const deleted = await this.db.query<{ id: string }>(
      `DELETE FROM project_contacts WHERE id = $1 AND org_id = $2 AND project_id = $3 RETURNING id`,
      [associationId, actor.orgId, projectId]
    );
    if (deleted.rows.length === 0) throw new DomainError('NOT_FOUND', 'Project Contact association not found');
    return { removedAssociationId: associationId, organisationContactPreserved: true };
  }
}

@Controller('v1/contacts')
@UseGuards(AuthContextGuard)
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get('people')
  listPeople(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('lifecycle') lifecycle?: string,
    @Query('q') q?: string
  ) {
    return this.contactsService.listPeople(auth, lifecycle === 'archived' ? 'archived' : 'active', q);
  }

  @Get('people/:personId')
  getPerson(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('personId') personId: string) {
    return this.contactsService.getPersonDetails(auth, personId);
  }

  @Post('people')
  createPerson(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreatePersonContactRequestSchema)) body: CreatePersonContactRequest
  ) {
    return this.contactsService.createPerson(auth, body);
  }

  @Patch('people/:personId')
  updatePerson(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('personId') personId: string,
    @Body(new ZodValidationPipe(UpdatePersonContactRequestSchema)) body: UpdatePersonContactRequest
  ) {
    return this.contactsService.updatePerson(auth, personId, body);
  }

  @Post('people/:personId/archive')
  archivePerson(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('personId') personId: string) {
    return this.contactsService.archivePerson(auth, personId);
  }

  @Post('people/:personId/restore')
  restorePerson(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('personId') personId: string) {
    return this.contactsService.restorePerson(auth, personId);
  }

  @Delete('people/:personId')
  deletePerson(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('personId') personId: string) {
    return this.contactsService.deletePersonPermanently(auth, personId);
  }

  @Get('companies')
  listCompanies(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('lifecycle') lifecycle?: string,
    @Query('q') q?: string
  ) {
    return this.contactsService.listCompanies(auth, lifecycle === 'archived' ? 'archived' : 'active', q);
  }

  @Get('companies/:companyId')
  getCompany(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('companyId') companyId: string) {
    return this.contactsService.getCompanyDetails(auth, companyId);
  }

  @Post('companies')
  createCompany(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateCompanyContactRequestSchema)) body: CreateCompanyContactRequest
  ) {
    return this.contactsService.createCompany(auth, body);
  }

  @Patch('companies/:companyId')
  updateCompany(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('companyId') companyId: string,
    @Body(new ZodValidationPipe(UpdateCompanyContactRequestSchema)) body: UpdateCompanyContactRequest
  ) {
    return this.contactsService.updateCompany(auth, companyId, body);
  }

  @Post('companies/:companyId/archive')
  archiveCompany(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('companyId') companyId: string) {
    return this.contactsService.archiveCompany(auth, companyId);
  }

  @Post('companies/:companyId/restore')
  restoreCompany(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('companyId') companyId: string) {
    return this.contactsService.restoreCompany(auth, companyId);
  }

  @Delete('companies/:companyId')
  deleteCompany(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('companyId') companyId: string) {
    return this.contactsService.deleteCompanyPermanently(auth, companyId);
  }

  @Get('duplicate-flags')
  listDuplicateFlags(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.contactsService.listDuplicateFlags(auth);
  }

  @Post('duplicate-flags')
  flagDuplicate(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(FlagDuplicateContactRequestSchema)) body: FlagDuplicateContactRequest
  ) {
    return this.contactsService.flagDuplicate(auth, body);
  }

  @Post('duplicate-flags/:flagId/dismiss')
  dismissDuplicateFlag(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('flagId') flagId: string) {
    return this.contactsService.dismissDuplicateFlag(auth, flagId);
  }

  @Post('merge')
  mergeContacts(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(MergeContactsRequestSchema)) body: MergeContactsRequest
  ) {
    return this.contactsService.mergeContacts(auth, body);
  }
}

@Controller('v1/projects/:projectId/contacts')
@UseGuards(AuthContextGuard)
export class ProjectContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.contactsService.listProjectContacts(auth, projectId);
  }

  @Post()
  add(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(AddProjectContactRequestSchema)) body: AddProjectContactRequest
  ) {
    return this.contactsService.addProjectContact(auth, projectId, body);
  }

  @Patch(':associationId')
  updateRole(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('associationId') associationId: string,
    @Body(new ZodValidationPipe(UpdateProjectContactRoleRequestSchema))
    body: UpdateProjectContactRoleRequest
  ) {
    return this.contactsService.updateProjectContactRole(auth, projectId, associationId, body);
  }

  @Delete(':associationId')
  remove(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('associationId') associationId: string
  ) {
    return this.contactsService.removeProjectContact(auth, projectId, associationId);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [ContactsController, ProjectContactsController],
  providers: [ContactsService],
  exports: [ContactsService]
})
export class ContactsModule {}
