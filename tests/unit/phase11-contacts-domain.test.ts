import { describe, expect, it } from 'vitest';
import {
  CompanyContactSummary,
  PersonContactSummary,
  ProjectContactItem,
  evaluateContactArchiveEligibility,
  evaluateContactPermanentDeleteEligibility,
  evaluatePersonMergeEligibility,
  extractDomainFromUrlOrEmail,
  filterAndSortProjectContacts,
  findCompanyDuplicateSuggestions,
  findPersonDuplicateSuggestions
} from '@cwos/domain';

describe('Phase 11 Domain — Organisation Contacts & Project Contacts', () => {
  const companies: CompanyContactSummary[] = [
    {
      id: 'c1',
      name: 'Atelier Structural',
      description: 'Structural engineering practice',
      website: 'https://www.atelierstructural.example',
      generalEmail: 'hello@atelierstructural.example',
      phone: '+1 555 0100',
      address: '100 King St',
      lifecycle: 'active',
      rowRevision: 1
    },
    {
      id: 'c2',
      name: 'Legacy Consultants',
      description: '',
      website: 'legacy.example',
      generalEmail: '',
      phone: '',
      address: '',
      lifecycle: 'archived',
      rowRevision: 2
    }
  ];

  const people: PersonContactSummary[] = [
    {
      id: 'p1',
      name: 'Maya Lin',
      designation: 'Principal Engineer',
      companyId: 'c1',
      companyName: 'Atelier Structural',
      companyLifecycle: 'active',
      emails: ['maya@atelierstructural.example'],
      phones: ['+1 555 0101'],
      lifecycle: 'active',
      rowRevision: 1
    },
    {
      id: 'p2',
      name: 'Maya Lin',
      designation: 'Independent Advisor',
      companyId: null,
      companyName: null,
      companyLifecycle: null,
      emails: ['maya.personal@example.org'],
      phones: [],
      lifecycle: 'active',
      rowRevision: 1
    }
  ];

  it('suggests person duplicates by email (strong signal) and name without blocking legitimate creation', () => {
    const byEmail = findPersonDuplicateSuggestions(
      { name: 'M. Lin', emails: ['MAYA@atelierstructural.example'] },
      people
    );
    expect(byEmail).toHaveLength(1);
    expect(byEmail[0]?.signal).toBe('email_match');
    expect(byEmail[0]?.candidate.id).toBe('p1');

    const byName = findPersonDuplicateSuggestions({ name: 'maya lin', emails: [] }, people);
    expect(byName).toHaveLength(2);
    expect(byName.every((s) => s.signal === 'name_match')).toBe(true);
  });

  it('suggests company duplicates by name and normalized website domain', () => {
    expect(extractDomainFromUrlOrEmail('https://www.atelierstructural.example/about')).toBe(
      'atelierstructural.example'
    );
    expect(extractDomainFromUrlOrEmail('info@legacy.example')).toBe('legacy.example');

    const byName = findCompanyDuplicateSuggestions({ name: 'Legacy Consultants' }, companies);
    expect(byName).toHaveLength(1);
    expect(byName[0]?.signal).toBe('name_match');
    expect(byName[0]?.reason).toContain('Archived');

    const byDomain = findCompanyDuplicateSuggestions(
      { name: 'Atelier Group', website: 'atelierstructural.example/projects' },
      companies
    );
    expect(byDomain).toHaveLength(1);
    expect(byDomain[0]?.signal).toBe('domain_match');
    expect(byDomain[0]?.candidate.id).toBe('c1');
  });

  it('enforces archive eligibility for unused vs used Person and Company contacts', () => {
    // Member can archive unused Person or unused Company
    expect(
      evaluateContactArchiveEligibility({
        actorRole: 'member',
        contactKind: 'person',
        directProjectLinkCount: 0
      }).allowed
    ).toBe(true);

    expect(
      evaluateContactArchiveEligibility({
        actorRole: 'member',
        contactKind: 'company',
        directProjectLinkCount: 0,
        linkedPeopleCount: 0
      }).allowed
    ).toBe(true);

    // Member CANNOT archive a Person with direct Project links
    expect(
      evaluateContactArchiveEligibility({
        actorRole: 'member',
        contactKind: 'person',
        directProjectLinkCount: 1
      }).allowed
    ).toBe(false);

    // Member CANNOT archive a Company with linked People (even if 0 direct Project links)
    expect(
      evaluateContactArchiveEligibility({
        actorRole: 'member',
        contactKind: 'company',
        directProjectLinkCount: 0,
        linkedPeopleCount: 1
      }).allowed
    ).toBe(false);

    // Owner/Admin CAN archive used Contacts
    expect(
      evaluateContactArchiveEligibility({
        actorRole: 'admin',
        contactKind: 'company',
        directProjectLinkCount: 2,
        linkedPeopleCount: 3
      }).allowed
    ).toBe(true);
  });

  it('restricts permanent delete to Owner/Admin AND strictly unused Contacts', () => {
    expect(
      evaluateContactPermanentDeleteEligibility({
        actorRole: 'member',
        contactKind: 'person',
        directProjectLinkCount: 0
      }).allowed
    ).toBe(false);

    expect(
      evaluateContactPermanentDeleteEligibility({
        actorRole: 'owner',
        contactKind: 'person',
        directProjectLinkCount: 1
      }).allowed
    ).toBe(false);

    expect(
      evaluateContactPermanentDeleteEligibility({
        actorRole: 'admin',
        contactKind: 'company',
        directProjectLinkCount: 0,
        linkedPeopleCount: 1
      }).allowed
    ).toBe(false);

    expect(
      evaluateContactPermanentDeleteEligibility({
        actorRole: 'owner',
        contactKind: 'company',
        directProjectLinkCount: 0,
        linkedPeopleCount: 0
      }).allowed
    ).toBe(true);
  });

  it('enforces same-Company context and Owner/Admin role for Person merges', () => {
    // Member denied
    expect(
      evaluatePersonMergeEligibility({
        actorRole: 'member',
        primary: { id: 'p1', companyId: 'c1' },
        duplicate: { id: 'p3', companyId: 'c1' }
      }).allowed
    ).toBe(false);

    // Different Company contexts strictly denied even for Owner
    const diffCompany = evaluatePersonMergeEligibility({
      actorRole: 'owner',
      primary: { id: 'p1', companyId: 'c1' },
      duplicate: { id: 'p2', companyId: null }
    });
    expect(diffCompany.allowed).toBe(false);
    expect(diffCompany.reason.toLowerCase()).toContain('different companies');

    // Same Company (or both null) allowed for Owner/Admin
    expect(
      evaluatePersonMergeEligibility({
        actorRole: 'admin',
        primary: { id: 'p1', companyId: 'c1' },
        duplicate: { id: 'p3', companyId: 'c1' }
      }).allowed
    ).toBe(true);
    expect(
      evaluatePersonMergeEligibility({
        actorRole: 'owner',
        primary: { id: 'p2', companyId: null },
        duplicate: { id: 'p4', companyId: null }
      }).allowed
    ).toBe(true);
  });

  it('filters and sorts Project Contacts flat into People and Companies consistently', () => {
    const items: ProjectContactItem[] = [
      {
        associationId: 'a1',
        projectId: 'proj-1',
        contactKind: 'person',
        contactId: 'p1',
        name: 'Zara Chen',
        projectRole: 'Structural Lead',
        designation: 'Principal',
        companyId: 'c1',
        companyName: 'Atelier Structural',
        companyLifecycle: 'active',
        contactLifecycle: 'active'
      },
      {
        associationId: 'a2',
        projectId: 'proj-1',
        contactKind: 'person',
        contactId: 'p2',
        name: 'Aaron Bell',
        projectRole: '',
        designation: 'Acoustic Consultant',
        companyId: 'c2',
        companyName: 'Soundworks',
        companyLifecycle: 'active',
        contactLifecycle: 'active'
      },
      {
        associationId: 'a3',
        projectId: 'proj-1',
        contactKind: 'company',
        contactId: 'c1',
        name: 'Atelier Structural',
        projectRole: 'Engineering Firm',
        designation: '',
        companyId: 'c1',
        companyName: 'Atelier Structural',
        companyLifecycle: 'active',
        contactLifecycle: 'active'
      }
    ];

    // Default sort by Name
    const defaultSorted = filterAndSortProjectContacts(items, {});
    expect(defaultSorted.people.map((p) => p.name)).toEqual(['Aaron Bell', 'Zara Chen']);
    expect(defaultSorted.companies.map((c) => c.name)).toEqual(['Atelier Structural']);

    // Sort by Project Role puts non-blank roles alphabetically before blank roles
    const byRole = filterAndSortProjectContacts(items, { sortBy: 'project_role' });
    expect(byRole.people.map((p) => p.name)).toEqual(['Zara Chen', 'Aaron Bell']);

    // Search by Designation
    const byDesignation = filterAndSortProjectContacts(items, { query: 'acoustic' });
    expect(byDesignation.people.map((p) => p.name)).toEqual(['Aaron Bell']);
    expect(byDesignation.companies).toHaveLength(0);

    // Company filter applies consistently to both People and Companies
    const byCompany = filterAndSortProjectContacts(items, { selectedCompanyIds: ['c1'] });
    expect(byCompany.people.map((p) => p.name)).toEqual(['Zara Chen']);
    expect(byCompany.companies.map((c) => c.name)).toEqual(['Atelier Structural']);

    // Multi-select Project Role filter
    const byRoleFilter = filterAndSortProjectContacts(items, {
      selectedRoles: ['Structural Lead', 'Engineering Firm']
    });
    expect(byRoleFilter.people.map((p) => p.name)).toEqual(['Zara Chen']);
    expect(byRoleFilter.companies.map((c) => c.name)).toEqual(['Atelier Structural']);
  });
});
