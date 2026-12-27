import { OrganisationRole } from '../types';

/**
 * Phase 11 — Organisation Contacts & Project Contacts Domain Rules
 * Authority: Product §§7.1–7.4, 8, 22–24; UX §§14.1, 37–38, 44; Tech §§20–21.3
 */

export type ContactLifecycle = 'active' | 'archived';
export type ContactKind = 'person' | 'company';
export type ProjectContactsSortOption = 'name' | 'project_role';

export interface PersonContactSummary {
  id: string;
  name: string;
  designation: string;
  companyId: string | null;
  companyName: string | null;
  companyLifecycle: ContactLifecycle | null;
  emails: string[];
  phones: string[];
  lifecycle: ContactLifecycle;
  rowRevision: number;
}

export interface CompanyContactSummary {
  id: string;
  name: string;
  description: string;
  website: string;
  generalEmail: string;
  phone: string;
  address: string;
  lifecycle: ContactLifecycle;
  rowRevision: number;
}

export interface ProjectContactItem {
  associationId: string;
  projectId: string;
  contactKind: ContactKind;
  contactId: string;
  name: string;
  projectRole: string;
  designation: string;
  companyId: string | null;
  companyName: string | null;
  companyLifecycle: ContactLifecycle | null;
  contactLifecycle: ContactLifecycle;
  /** The first phone number and address, so nobody has to open the Contact to call or write (UX-134). */
  phone?: string;
  email?: string;
}

export interface DuplicateSuggestion<T> {
  candidate: T;
  signal: 'email_match' | 'name_match' | 'domain_match';
  reason: string;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

export function extractDomainFromUrlOrEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    const parts = trimmed.split('@');
    return parts[1]?.trim() || null;
  }
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const host = new URL(withScheme).hostname.replace(/^www\./, '');
    return host || null;
  } catch {
    return null;
  }
}

/**
 * Unobtrusive duplicate suggestions for Person Contact creation (Product §7; UX §37.2):
 * - Email match is a strong suggestion signal, NEVER unique identity or a hard block.
 * - Exact/similar name is a secondary signal.
 */
export function findPersonDuplicateSuggestions(
  input: { name: string; emails?: readonly string[] },
  existingPeople: readonly PersonContactSummary[]
): DuplicateSuggestion<PersonContactSummary>[] {
  const nameNorm = normalizeText(input.name);
  const inputEmails = new Set((input.emails ?? []).map(normalizeText).filter(Boolean));
  const suggestions: DuplicateSuggestion<PersonContactSummary>[] = [];

  for (const person of existingPeople) {
    const personEmails = person.emails.map(normalizeText);
    const matchedEmail = personEmails.find((e) => inputEmails.has(e));
    if (matchedEmail) {
      suggestions.push({
        candidate: person,
        signal: 'email_match',
        reason: `Matches existing email ${matchedEmail}${person.companyName ? ` (${person.companyName})` : ''}`
      });
      continue;
    }
    if (nameNorm.length >= 2 && normalizeText(person.name) === nameNorm) {
      suggestions.push({
        candidate: person,
        signal: 'name_match',
        reason: `Same name${person.companyName ? ` at ${person.companyName}` : ''}${person.designation ? ` · ${person.designation}` : ''}`
      });
    }
  }

  return suggestions;
}

/**
 * Unobtrusive duplicate suggestions for Company Contact creation (Product §7; UX §37.2):
 * - Matches Company Name or normalized website domain without blocking creation.
 */
export function findCompanyDuplicateSuggestions(
  input: { name: string; website?: string },
  existingCompanies: readonly CompanyContactSummary[]
): DuplicateSuggestion<CompanyContactSummary>[] {
  const nameNorm = normalizeText(input.name);
  const inputDomain = extractDomainFromUrlOrEmail(input.website ?? '');
  const suggestions: DuplicateSuggestion<CompanyContactSummary>[] = [];

  for (const company of existingCompanies) {
    if (nameNorm.length >= 2 && normalizeText(company.name) === nameNorm) {
      suggestions.push({
        candidate: company,
        signal: 'name_match',
        reason: `Matches existing Company "${company.name}"${company.lifecycle === 'archived' ? ' (Archived)' : ''}`
      });
      continue;
    }
    const existingDomain = extractDomainFromUrlOrEmail(company.website);
    if (inputDomain && existingDomain && inputDomain === existingDomain) {
      suggestions.push({
        candidate: company,
        signal: 'domain_match',
        reason: `Matches existing Company website domain ${existingDomain}`
      });
    }
  }

  return suggestions;
}

/**
 * Archive eligibility (UX §37.4):
 * - All active Members may archive UNUSED Contacts (Person: 0 direct Project links;
 *   Company: 0 direct Project links AND 0 linked People including archived People).
 * - Owner/Admin may archive Contacts that have existing relationships (existing links remain intact).
 */
export function evaluateContactArchiveEligibility(params: {
  actorRole: OrganisationRole;
  contactKind: ContactKind;
  directProjectLinkCount: number;
  linkedPeopleCount?: number;
}): { allowed: boolean; isUnused: boolean; reason: string } {
  const linkedPeople = params.contactKind === 'company' ? (params.linkedPeopleCount ?? 0) : 0;
  const isUnused = params.directProjectLinkCount === 0 && linkedPeople === 0;
  if (isUnused) {
    return {
      allowed: true,
      isUnused: true,
      reason: 'Unused Contact may be archived by any active Organisation Member'
    };
  }
  if (params.actorRole === 'owner' || params.actorRole === 'admin') {
    return {
      allowed: true,
      isUnused: false,
      reason: 'Owner/Admin may archive a Contact with existing relationships; existing links remain intact'
    };
  }
  return {
    allowed: false,
    isUnused: false,
    reason: 'Only Organisation Owner or Admin may archive a Contact that has existing Project or Person associations'
  };
}

/**
 * Permanent Delete eligibility (UX §37.4):
 * - Strictly Owner/Admin ONLY AND strictly UNUSED (0 direct Project links; Company also 0 linked People including archived).
 */
export function evaluateContactPermanentDeleteEligibility(params: {
  actorRole: OrganisationRole;
  contactKind: ContactKind;
  directProjectLinkCount: number;
  linkedPeopleCount?: number;
}): { allowed: boolean; reason: string } {
  if (params.actorRole !== 'owner' && params.actorRole !== 'admin') {
    return {
      allowed: false,
      reason: 'Permanent deletion is restricted to Organisation Owner or Admin'
    };
  }
  const linkedPeople = params.contactKind === 'company' ? (params.linkedPeopleCount ?? 0) : 0;
  if (params.directProjectLinkCount > 0 || linkedPeople > 0) {
    return {
      allowed: false,
      reason: 'Cannot permanently delete a Contact with existing Project or Person associations; Archive instead'
    };
  }
  return { allowed: true, reason: 'Unused Contact eligible for Owner/Admin permanent deletion' };
}

/**
 * Person Merge eligibility (Product §7.3; UX §37.4):
 * - Strictly Owner/Admin ONLY.
 * - Genuine duplicates within the SAME Company context ONLY — NEVER merge different-employer Person Contacts!
 */
export function evaluatePersonMergeEligibility(params: {
  actorRole: OrganisationRole;
  primary: Pick<PersonContactSummary, 'id' | 'companyId'>;
  duplicate: Pick<PersonContactSummary, 'id' | 'companyId'>;
}): { allowed: boolean; reason: string } {
  if (params.actorRole !== 'owner' && params.actorRole !== 'admin') {
    return { allowed: false, reason: 'Contact merges are restricted to Organisation Owner or Admin' };
  }
  if (params.primary.id === params.duplicate.id) {
    return { allowed: false, reason: 'Cannot merge a Contact with itself' };
  }
  if ((params.primary.companyId ?? null) !== (params.duplicate.companyId ?? null)) {
    return {
      allowed: false,
      reason:
        'Person Contacts at different Companies represent separate employer contexts and must never be merged'
    };
  }
  return { allowed: true, reason: 'Same Company context duplicate eligible for Owner/Admin merge' };
}

function compareAlphaAsc(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
}

/**
 * Filters and sorts Project Contacts (UX §37.3):
 * - Search by Name, Company, Designation, Project Role.
 * - Multi-select Project Role and Company filters applied consistently to both People and Companies.
 * - Sort: Name (default) or Project Role (alphabetic, blank roles last).
 * - Returns flat `people` and `companies` lists (never nested).
 */
export function filterAndSortProjectContacts(
  items: readonly ProjectContactItem[],
  params: {
    query?: string;
    selectedRoles?: readonly string[];
    selectedCompanyIds?: readonly string[];
    sortBy?: ProjectContactsSortOption;
  }
): { people: ProjectContactItem[]; companies: ProjectContactItem[] } {
  const q = normalizeText(params.query ?? '');
  const roleSet = new Set((params.selectedRoles ?? []).map(normalizeText).filter(Boolean));
  const companySet = new Set((params.selectedCompanyIds ?? []).filter(Boolean));
  const sortBy = params.sortBy ?? 'name';

  const filtered = items.filter((item) => {
    if (q) {
      const haystack = [item.name, item.companyName ?? '', item.designation, item.projectRole]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (roleSet.size > 0 && !roleSet.has(normalizeText(item.projectRole))) {
      return false;
    }
    if (companySet.size > 0) {
      const effectiveCompanyId = item.contactKind === 'company' ? item.contactId : item.companyId;
      if (!effectiveCompanyId || !companySet.has(effectiveCompanyId)) {
        return false;
      }
    }
    return true;
  });

  const sortFn = (a: ProjectContactItem, b: ProjectContactItem) => {
    if (sortBy === 'project_role') {
      const ra = a.projectRole.trim();
      const rb = b.projectRole.trim();
      if (ra && !rb) return -1;
      if (!ra && rb) return 1;
      if (ra && rb) {
        const diff = compareAlphaAsc(ra, rb);
        if (diff !== 0) return diff;
      }
    }
    return compareAlphaAsc(a.name, b.name);
  };

  const people = filtered.filter((i) => i.contactKind === 'person').sort(sortFn);
  const companies = filtered.filter((i) => i.contactKind === 'company').sort(sortFn);
  return { people, companies };
}
