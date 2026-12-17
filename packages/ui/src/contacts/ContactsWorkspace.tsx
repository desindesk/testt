import React, { useMemo, useState } from 'react';
import {
  CompanyContactSummary,
  ContactLifecycle,
  OrganisationLifecycle,
  OrganisationRole,
  PersonContactSummary,
  evaluateContactArchiveEligibility,
  evaluateContactPermanentDeleteEligibility,
  findCompanyDuplicateSuggestions,
  findPersonDuplicateSuggestions
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog } from '../components/Overlays';
import { SegmentedControl } from '../components/SegmentedControl';

export interface ContactDirectProjectLink {
  associationId: string;
  projectId: string;
  projectName: string;
  projectRole: string;
}

export interface PersonDetailsData {
  person: PersonContactSummary & { archivedAt?: string | null; updatedAt?: string };
  projectsAssociated: ContactDirectProjectLink[];
  totalDirectProjectLinks: number;
}

export interface CompanyDetailsData {
  company: CompanyContactSummary & { archivedAt?: string | null; updatedAt?: string };
  linkedPeople: Array<{ id: string; name: string; designation: string; lifecycle: ContactLifecycle }>;
  projectsAssociated: ContactDirectProjectLink[];
  totalDirectProjectLinks: number;
}

export interface ContactsWorkspaceProps {
  loadState?: ListLoadState;
  onReload?: () => void;
  orgRole: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  people: PersonContactSummary[];
  archivedPeople: PersonContactSummary[];
  companies: CompanyContactSummary[];
  archivedCompanies: CompanyContactSummary[];
  selectedPersonDetails: PersonDetailsData | null;
  selectedCompanyDetails: CompanyDetailsData | null;
  onSelectPerson: (personId: string) => Promise<void>;
  onSelectCompany: (companyId: string) => Promise<void>;
  onClearSelection: () => void;
  onCreatePerson: (input: {
    name: string;
    designation: string;
    companyId: string | null;
    provisionalCompany?: {
      name: string;
      description: string;
      website: string;
      generalEmail: string;
      phone: string;
      address: string;
    };
    emails: string[];
    phones: string[];
  }) => Promise<void>;
  onUpdatePerson: (
    personId: string,
    input: {
      name: string;
      designation: string;
      companyId: string | null;
      emails: string[];
      phones: string[];
      expectedRevision: number;
    }
  ) => Promise<void>;
  onArchivePerson: (personId: string) => Promise<void>;
  onRestorePerson: (personId: string) => Promise<void>;
  onDeletePerson: (personId: string) => Promise<void>;
  onCreateCompany: (input: {
    name: string;
    description: string;
    website: string;
    generalEmail: string;
    phone: string;
    address: string;
  }) => Promise<void>;
  onUpdateCompany: (
    companyId: string,
    input: {
      name: string;
      description: string;
      website: string;
      generalEmail: string;
      phone: string;
      address: string;
      expectedRevision: number;
    }
  ) => Promise<void>;
  onArchiveCompany: (companyId: string) => Promise<void>;
  onRestoreCompany: (companyId: string) => Promise<void>;
  onDeleteCompany: (companyId: string) => Promise<void>;
  onOpenProjectContacts: (projectId: string) => void;
}

/**
 * Phase 11 — Organisation Contacts Directory (Home → Contacts).
 * Authority: Product §§7.1–7.4; UX §37.1, §37.2, §37.4.
 */
export const ContactsWorkspace: React.FC<ContactsWorkspaceProps> = ({
  loadState = 'ready',
  onReload,
  orgRole,
  orgLifecycle,
  people,
  archivedPeople,
  companies,
  archivedCompanies,
  selectedPersonDetails,
  selectedCompanyDetails,
  onSelectPerson,
  onSelectCompany,
  onClearSelection,
  onCreatePerson,
  onUpdatePerson,
  onArchivePerson,
  onRestorePerson,
  onDeletePerson,
  onCreateCompany,
  onUpdateCompany,
  onArchiveCompany,
  onRestoreCompany,
  onDeleteCompany,
  onOpenProjectContacts
}) => {
  const canMutate = orgLifecycle === 'active';
  const [activeTab, setActiveTab] = useState<'people' | 'companies'>('people');
  const [viewLifecycle, setViewLifecycle] = useState<ContactLifecycle>('active');
  const [searchQuery, setSearchQuery] = useState('');

  // Add/Edit Person modal
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<PersonContactSummary | null>(null);
  const [pName, setPName] = useState('');
  const [pDesignation, setPDesignation] = useState('');
  const [pCompanyId, setPCompanyId] = useState<string | null>(null);
  const [pCompanyQuery, setPCompanyQuery] = useState('');
  const [provisionalCompany, setProvisionalCompany] = useState<{
    name: string;
    description: string;
    website: string;
    generalEmail: string;
    phone: string;
    address: string;
  } | null>(null);
  const [creatingProvisionalComp, setCreatingProvisionalComp] = useState(false);
  const [provName, setProvName] = useState('');
  const [provWebsite, setProvWebsite] = useState('');
  const [provEmail, setProvEmail] = useState('');
  const [provPhone, setProvPhone] = useState('');
  const [pEmailsText, setPEmailsText] = useState('');
  const [pPhonesText, setPPhonesText] = useState('');

  // Add/Edit Company modal
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<CompanyContactSummary | null>(null);
  const [cName, setCName] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cWebsite, setCWebsite] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cAddress, setCAddress] = useState('');

  // Confirm dialogs
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'person' | 'company'; id: string; name: string } | null>(
    null
  );

  const visiblePeople = useMemo(() => {
    const src = viewLifecycle === 'archived' ? archivedPeople : people;
    const q = searchQuery.trim().toLowerCase();
    return src
      .filter((p) => {
        if (!q) return true;
        return [p.name, p.designation, p.companyName ?? '', ...p.emails].join(' ').toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [people, archivedPeople, viewLifecycle, searchQuery]);

  const visibleCompanies = useMemo(() => {
    const src = viewLifecycle === 'archived' ? archivedCompanies : companies;
    const q = searchQuery.trim().toLowerCase();
    return src
      .filter((c) => {
        if (!q) return true;
        return [c.name, c.website, c.generalEmail].join(' ').toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [companies, archivedCompanies, viewLifecycle, searchQuery]);

  const matchingActiveCompanies = useMemo(() => {
    const q = pCompanyQuery.trim().toLowerCase();
    if (!q) return companies.slice(0, 8);
    return companies.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 8);
  }, [companies, pCompanyQuery]);

  const matchingArchivedCompanies = useMemo(() => {
    const q = pCompanyQuery.trim().toLowerCase();
    if (!q) return [];
    return archivedCompanies.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 4);
  }, [archivedCompanies, pCompanyQuery]);

  const personDuplicates = useMemo(() => {
    if (editingPerson || !personModalOpen) return [];
    const emails = pEmailsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return findPersonDuplicateSuggestions({ name: pName, emails }, people);
  }, [editingPerson, personModalOpen, pName, pEmailsText, people]);

  const companyDuplicates = useMemo(() => {
    if (editingCompany || !companyModalOpen) return [];
    return findCompanyDuplicateSuggestions({ name: cName, website: cWebsite }, [...companies, ...archivedCompanies]);
  }, [editingCompany, companyModalOpen, cName, cWebsite, companies, archivedCompanies]);

  const openAddPerson = (preselectedCompany?: CompanyContactSummary) => {
    setEditingPerson(null);
    setPName('');
    setPDesignation('');
    setPCompanyId(preselectedCompany?.id ?? null);
    setPCompanyQuery(preselectedCompany?.name ?? '');
    setProvisionalCompany(null);
    setCreatingProvisionalComp(false);
    setPEmailsText('');
    setPPhonesText('');
    setPersonModalOpen(true);
  };

  const openEditPerson = (person: PersonContactSummary) => {
    setEditingPerson(person);
    setPName(person.name);
    setPDesignation(person.designation);
    setPCompanyId(person.companyId);
    setPCompanyQuery(person.companyName ?? '');
    setProvisionalCompany(null);
    setCreatingProvisionalComp(false);
    setPEmailsText(person.emails.join(', '));
    setPPhonesText(person.phones.join(', '));
    setPersonModalOpen(true);
  };

  const openAddCompany = () => {
    setEditingCompany(null);
    setCName('');
    setCDesc('');
    setCWebsite('');
    setCEmail('');
    setCPhone('');
    setCAddress('');
    setCompanyModalOpen(true);
  };

  const openEditCompany = (comp: CompanyContactSummary) => {
    setEditingCompany(comp);
    setCName(comp.name);
    setCDesc(comp.description);
    setCWebsite(comp.website);
    setCEmail(comp.generalEmail);
    setCPhone(comp.phone);
    setCAddress(comp.address);
    setCompanyModalOpen(true);
  };

  return (
    <div data-testid="org-contacts-workspace" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* Header & Tabs: People (default) · Companies */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-3)' }}>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Contacts</h1>
          <SegmentedControl
            ariaLabel="Contacts directory tabs"
            size="sm"
            value={activeTab}
            onChange={(nextTab) => {
              setActiveTab(nextTab);
              onClearSelection();
            }}
            options={[
              { id: 'people', label: 'People' },
              { id: 'companies', label: 'Companies' }
            ]}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          <SegmentedControl
            mode="group"
            size="sm"
            ariaLabel="Contacts lifecycle filter"
            value={viewLifecycle}
            onChange={setViewLifecycle}
            options={[
              { id: 'active', label: 'Active' },
              { id: 'archived', label: 'Archived' }
            ]}
          />
          {canMutate ? (
            activeTab === 'people' ? (
              <Button size="sm" variant="primary" data-testid="add-person-contact-btn" onClick={() => openAddPerson()}>
                + Add Person
              </Button>
            ) : (
              <Button size="sm" variant="primary" data-testid="add-company-contact-btn" onClick={openAddCompany}>
                + Add Company
              </Button>
            )
          ) : null}
        </div>
      </div>

      {/* Search */}
      <input
        type="search"
        aria-label="Search Contacts"
        placeholder={activeTab === 'people' ? 'Search People by name, designation, company…' : 'Search Companies…'}
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        style={{
          maxWidth: '420px',
          padding: '6px 10px',
          borderRadius: 'var(--cw-radius-md)',
          border: '1px solid var(--cw-border-strong)',
          background: 'var(--cw-bg-surface)',
          font: 'inherit',
          fontSize: '13px'
        }}
      />

      {/* Person Details View */}
      {selectedPersonDetails ? (
        <div
          data-testid="person-contact-details"
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-4)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <Button size="sm" variant="ghost" onClick={onClearSelection}>
                ← Back
              </Button>
              <h2 style={{ margin: 0, fontSize: '18px' }}>{selectedPersonDetails.person.name}</h2>
              {selectedPersonDetails.person.lifecycle === 'archived' ? (
                <StatusPill tone="neutral">Archived</StatusPill>
              ) : null}
            </div>
            {canMutate ? (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <Button size="sm" variant="secondary" onClick={() => openEditPerson(selectedPersonDetails.person)}>
                  Edit
                </Button>
                {selectedPersonDetails.person.lifecycle === 'archived' ? (
                  <Button size="sm" variant="secondary" onClick={() => void onRestorePerson(selectedPersonDetails.person.id)}>
                    Restore
                  </Button>
                ) : evaluateContactArchiveEligibility({
                    actorRole: orgRole,
                    contactKind: 'person',
                    directProjectLinkCount: selectedPersonDetails.totalDirectProjectLinks
                  }).allowed ? (
                  <Button size="sm" variant="ghost" onClick={() => void onArchivePerson(selectedPersonDetails.person.id)}>
                    Archive
                  </Button>
                ) : null}
                {evaluateContactPermanentDeleteEligibility({
                  actorRole: orgRole,
                  contactKind: 'person',
                  directProjectLinkCount: selectedPersonDetails.totalDirectProjectLinks
                }).allowed ? (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      setConfirmDelete({
                        kind: 'person',
                        id: selectedPersonDetails.person.id,
                        name: selectedPersonDetails.person.name
                      })
                    }
                  >
                    Delete Permanently
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          <dl style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '8px 12px', margin: 0, fontSize: '13px' }}>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Designation</dt>
            <dd style={{ margin: 0 }}>{selectedPersonDetails.person.designation || '—'}</dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Company</dt>
            <dd style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
              {selectedPersonDetails.person.companyId ? (
                <>
                  <button
                    type="button"
                    onClick={() => void onSelectCompany(selectedPersonDetails.person.companyId!)}
                    style={{ border: 'none', background: 'transparent', padding: 0, color: 'var(--cw-accent-text)', cursor: 'pointer', font: 'inherit' }}
                  >
                    {selectedPersonDetails.person.companyName}
                  </button>
                  {selectedPersonDetails.person.companyLifecycle === 'archived' ? (
                    <StatusPill tone="neutral">Archived</StatusPill>
                  ) : null}
                </>
              ) : (
                '—'
              )}
            </dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Email</dt>
            <dd style={{ margin: 0 }}>{selectedPersonDetails.person.emails.join(', ') || '—'}</dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Phone</dt>
            <dd style={{ margin: 0 }}>{selectedPersonDetails.person.phones.join(', ') || '—'}</dd>
          </dl>

          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>Projects Associated</h3>
            {selectedPersonDetails.projectsAssociated.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>No direct Project associations.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {selectedPersonDetails.projectsAssociated.map((link) => (
                  <button
                    key={link.associationId}
                    type="button"
                    onClick={() => onOpenProjectContacts(link.projectId)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-canvas)',
                      cursor: 'pointer',
                      font: 'inherit',
                      fontSize: '13px'
                    }}
                  >
                    <strong>{link.projectName}</strong>
                    <span style={{ color: 'var(--cw-text-secondary)' }}>{link.projectRole || 'Project Contact'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : selectedCompanyDetails ? (
        /* Company Details View */
        <div
          data-testid="company-contact-details"
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-4)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <Button size="sm" variant="ghost" onClick={onClearSelection}>
                ← Back
              </Button>
              <h2 style={{ margin: 0, fontSize: '18px' }}>{selectedCompanyDetails.company.name}</h2>
              {selectedCompanyDetails.company.lifecycle === 'archived' ? (
                <StatusPill tone="neutral">Archived</StatusPill>
              ) : null}
            </div>
            {canMutate ? (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {selectedCompanyDetails.company.lifecycle === 'active' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openAddPerson(selectedCompanyDetails.company)}
                  >
                    + Add Person
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" onClick={() => openEditCompany(selectedCompanyDetails.company)}>
                  Edit
                </Button>
                {selectedCompanyDetails.company.lifecycle === 'archived' ? (
                  <Button size="sm" variant="secondary" onClick={() => void onRestoreCompany(selectedCompanyDetails.company.id)}>
                    Restore
                  </Button>
                ) : evaluateContactArchiveEligibility({
                    actorRole: orgRole,
                    contactKind: 'company',
                    directProjectLinkCount: selectedCompanyDetails.totalDirectProjectLinks,
                    linkedPeopleCount: selectedCompanyDetails.linkedPeople.length
                  }).allowed ? (
                  <Button size="sm" variant="ghost" onClick={() => void onArchiveCompany(selectedCompanyDetails.company.id)}>
                    Archive
                  </Button>
                ) : null}
                {evaluateContactPermanentDeleteEligibility({
                  actorRole: orgRole,
                  contactKind: 'company',
                  directProjectLinkCount: selectedCompanyDetails.totalDirectProjectLinks,
                  linkedPeopleCount: selectedCompanyDetails.linkedPeople.length
                }).allowed ? (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      setConfirmDelete({
                        kind: 'company',
                        id: selectedCompanyDetails.company.id,
                        name: selectedCompanyDetails.company.name
                      })
                    }
                  >
                    Delete Permanently
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          <dl style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '8px 12px', margin: 0, fontSize: '13px' }}>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Description</dt>
            <dd style={{ margin: 0 }}>{selectedCompanyDetails.company.description || '—'}</dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Website</dt>
            <dd style={{ margin: 0 }}>{selectedCompanyDetails.company.website || '—'}</dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>General email</dt>
            <dd style={{ margin: 0 }}>{selectedCompanyDetails.company.generalEmail || '—'}</dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Phone</dt>
            <dd style={{ margin: 0 }}>{selectedCompanyDetails.company.phone || '—'}</dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Address</dt>
            <dd style={{ margin: 0 }}>{selectedCompanyDetails.company.address || '—'}</dd>
          </dl>

          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>People</h3>
            {selectedCompanyDetails.linkedPeople.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>No People linked to this Company.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {selectedCompanyDetails.linkedPeople.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void onSelectPerson(p.id)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-canvas)',
                      cursor: 'pointer',
                      font: 'inherit',
                      fontSize: '13px'
                    }}
                  >
                    <span>
                      <strong>{p.name}</strong>
                      {p.designation ? ` · ${p.designation}` : ''}
                    </span>
                    {p.lifecycle === 'archived' ? <StatusPill tone="neutral">Archived</StatusPill> : null}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>Projects Associated</h3>
            {selectedCompanyDetails.projectsAssociated.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>No direct Project associations.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {selectedCompanyDetails.projectsAssociated.map((link) => (
                  <button
                    key={link.associationId}
                    type="button"
                    onClick={() => onOpenProjectContacts(link.projectId)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-canvas)',
                      cursor: 'pointer',
                      font: 'inherit',
                      fontSize: '13px'
                    }}
                  >
                    <strong>{link.projectName}</strong>
                    <span style={{ color: 'var(--cw-text-secondary)' }}>{link.projectRole || 'Project Contact'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'people' ? (
        /* Alphabetical People Directory List */
        <div
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          {visiblePeople.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="Contacts" rowHeight={44} onRetry={onReload} />
          ) : visiblePeople.length === 0 ? (
            <p style={{ margin: 'var(--cw-space-3)', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No {viewLifecycle} Person Contacts found.
            </p>
          ) : (
            visiblePeople.map((person) => {
              const secondary = [person.designation, person.companyName].filter(Boolean).join(' · ');
              return (
                <button
                  key={person.id}
                  type="button"
                  className="cw-virtual-row"
                  onClick={() => void onSelectPerson(person.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 'var(--cw-radius-sm)',
                    border: '1px solid transparent',
                    background: 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                    font: 'inherit'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 500 }}>{person.name}</div>
                    {secondary ? (
                      <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{secondary}</div>
                    ) : null}
                  </div>
                  {person.lifecycle === 'archived' ? <StatusPill tone="neutral">Archived</StatusPill> : null}
                </button>
              );
            })
          )}
        </div>
      ) : (
        /* Alphabetical Companies Directory List */
        <div
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          {visibleCompanies.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="Contacts" rowHeight={44} onRetry={onReload} />
          ) : visibleCompanies.length === 0 ? (
            <p style={{ margin: 'var(--cw-space-3)', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No {viewLifecycle} Company Contacts found.
            </p>
          ) : (
            visibleCompanies.map((comp) => (
              <button
                key={comp.id}
                type="button"
                onClick={() => void onSelectCompany(comp.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 'var(--cw-radius-sm)',
                  border: '1px solid transparent',
                  background: 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                  font: 'inherit'
                }}
              >
                <span style={{ fontSize: '14px', fontWeight: 500 }}>{comp.name}</span>
                {comp.lifecycle === 'archived' ? <StatusPill tone="neutral">Archived</StatusPill> : null}
              </button>
            ))
          )}
        </div>
      )}

      {/* Structured Add / Edit Person Dialog (Save / Cancel + Provisional Company + Duplicate Suggestions) */}
      <Dialog
        open={personModalOpen}
        title={editingPerson ? 'Edit Person Contact' : 'Add Person'}
        onClose={() => {
          setPersonModalOpen(false);
          setProvisionalCompany(null);
          setCreatingProvisionalComp(false);
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Changes here update the shared Organisation Contacts directory.
          </p>

          {creatingProvisionalComp ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px', background: 'var(--cw-bg-subtle)', borderRadius: 'var(--cw-radius-md)' }}>
              <strong style={{ fontSize: '13px' }}>Create New Company (provisional until Person is saved)</strong>
              <input
                type="text"
                placeholder="Company Name *"
                value={provName}
                onChange={(e) => setProvName(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />
              <input
                type="text"
                placeholder="Website (optional)"
                value={provWebsite}
                onChange={(e) => setProvWebsite(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />
              <input
                type="email"
                placeholder="General email (optional)"
                value={provEmail}
                onChange={(e) => setProvEmail(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />
              <input
                type="text"
                placeholder="Phone (optional)"
                value={provPhone}
                onChange={(e) => setProvPhone(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />
              <div style={{ display: 'flex', gap: 'var(--cw-space-2)', justifyContent: 'flex-end' }}>
                <Button size="sm" variant="ghost" onClick={() => setCreatingProvisionalComp(false)}>
                  Back
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!provName.trim()}
                  onClick={() => {
                    setProvisionalCompany({
                      name: provName.trim(),
                      description: '',
                      website: provWebsite.trim(),
                      generalEmail: provEmail.trim(),
                      phone: provPhone.trim(),
                      address: ''
                    });
                    setPCompanyId(null);
                    setPCompanyQuery(provName.trim());
                    setCreatingProvisionalComp(false);
                  }}
                >
                  Use Provisional Company
                </Button>
              </div>
            </div>
          ) : (
            <>
              <input
                type="text"
                aria-label="Person Name"
                placeholder="Name *"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />
              <input
                type="text"
                aria-label="Designation"
                placeholder="Designation (optional)"
                value={pDesignation}
                onChange={(e) => setPDesignation(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />

              {/* Searchable Company autocomplete picker */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <input
                  type="text"
                  aria-label="Company picker"
                  placeholder="Search shared Company (optional)…"
                  value={pCompanyQuery}
                  onChange={(e) => {
                    setPCompanyQuery(e.target.value);
                    setPCompanyId(null);
                    setProvisionalCompany(null);
                  }}
                  style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
                />
                {provisionalCompany ? (
                  <div style={{ fontSize: '12px', color: 'var(--cw-accent-text)' }}>
                    Provisional Company selected: <strong>{provisionalCompany.name}</strong> (saved atomically with Person)
                  </div>
                ) : pCompanyQuery.trim() && !pCompanyId ? (
                  <div style={{ border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-sm)', padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {matchingActiveCompanies.map((c) => (
                      <Button
                        key={c.id}
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setPCompanyId(c.id);
                          setPCompanyQuery(c.name);
                        }}
                      >
                        {c.name}
                      </Button>
                    ))}
                    {matchingArchivedCompanies.map((c) => (
                      <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', padding: '4px 8px' }}>
                        <span>{c.name} (Archived — restore before linking)</span>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            await onRestoreCompany(c.id);
                            setPCompanyId(c.id);
                            setPCompanyQuery(c.name);
                          }}
                        >
                          Restore
                        </Button>
                      </div>
                    ))}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setProvName(pCompanyQuery.trim());
                        setProvWebsite('');
                        setProvEmail('');
                        setProvPhone('');
                        setCreatingProvisionalComp(true);
                      }}
                    >
                      + Create New Company "{pCompanyQuery.trim()}"
                    </Button>
                  </div>
                ) : null}
              </div>

              {editingPerson && pCompanyId !== editingPerson.companyId ? (
                <div style={{ fontSize: '12px', color: 'var(--cw-status-warning)' }}>
                  Changing Company updates this Contact's existing Project display. For a career move to a new employer, create a new Person Contact instead.
                </div>
              ) : null}

              <input
                type="text"
                placeholder="Email(s), comma-separated (optional)"
                value={pEmailsText}
                onChange={(e) => setPEmailsText(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />
              <input
                type="text"
                placeholder="Phone(s), comma-separated (optional)"
                value={pPhonesText}
                onChange={(e) => setPPhonesText(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />

              {/* Unobtrusive duplicate suggestions (never blocks creation) */}
              {personDuplicates.length > 0 ? (
                <div
                  data-testid="person-duplicate-suggestions"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--cw-radius-sm)',
                    background: 'var(--cw-bg-subtle)',
                    border: '1px solid var(--cw-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>Possible existing Contact</div>
                  {personDuplicates.map((s) => (
                    <div key={s.candidate.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                      <span>
                        <strong>{s.candidate.name}</strong> — {s.reason}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setPersonModalOpen(false);
                          void onSelectPerson(s.candidate.id);
                        }}
                      >
                        Use Existing Contact
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPersonModalOpen(false);
                    setProvisionalCompany(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!pName.trim()}
                  onClick={async () => {
                    const emails = pEmailsText
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const phones = pPhonesText
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (editingPerson) {
                      await onUpdatePerson(editingPerson.id, {
                        name: pName.trim(),
                        designation: pDesignation.trim(),
                        companyId: pCompanyId,
                        emails,
                        phones,
                        expectedRevision: editingPerson.rowRevision
                      });
                    } else {
                      await onCreatePerson({
                        name: pName.trim(),
                        designation: pDesignation.trim(),
                        companyId: pCompanyId,
                        provisionalCompany: provisionalCompany ?? undefined,
                        emails,
                        phones
                      });
                    }
                    setPersonModalOpen(false);
                    setProvisionalCompany(null);
                  }}
                >
                  {editingPerson ? 'Save' : 'Create Person'}
                </Button>
              </div>
            </>
          )}
        </div>
      </Dialog>

      {/* Structured Add / Edit Company Dialog */}
      <Dialog
        open={companyModalOpen}
        title={editingCompany ? 'Edit Company Contact' : 'Add Company'}
        onClose={() => setCompanyModalOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Changes here update the shared Organisation Contacts directory.
          </p>
          <input
            type="text"
            aria-label="Company Name"
            placeholder="Company Name *"
            value={cName}
            onChange={(e) => setCName(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={cDesc}
            onChange={(e) => setCDesc(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <input
            type="text"
            placeholder="Website / domain (optional)"
            value={cWebsite}
            onChange={(e) => setCWebsite(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <input
            type="email"
            placeholder="General email (optional)"
            value={cEmail}
            onChange={(e) => setCEmail(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <input
            type="text"
            placeholder="Phone (optional)"
            value={cPhone}
            onChange={(e) => setCPhone(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <input
            type="text"
            placeholder="Address (optional)"
            value={cAddress}
            onChange={(e) => setCAddress(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />

          {companyDuplicates.length > 0 ? (
            <div style={{ padding: 'var(--cw-space-2)', borderRadius: 'var(--cw-radius-sm)', background: 'var(--cw-bg-subtle)', fontSize: '12px' }}>
              <strong>Possible existing Company:</strong>{' '}
              {companyDuplicates.map((d) => d.candidate.name).join(', ')}
            </div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button size="sm" variant="ghost" onClick={() => setCompanyModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!cName.trim()}
              onClick={async () => {
                if (editingCompany) {
                  await onUpdateCompany(editingCompany.id, {
                    name: cName.trim(),
                    description: cDesc.trim(),
                    website: cWebsite.trim(),
                    generalEmail: cEmail.trim(),
                    phone: cPhone.trim(),
                    address: cAddress.trim(),
                    expectedRevision: editingCompany.rowRevision
                  });
                } else {
                  await onCreateCompany({
                    name: cName.trim(),
                    description: cDesc.trim(),
                    website: cWebsite.trim(),
                    generalEmail: cEmail.trim(),
                    phone: cPhone.trim(),
                    address: cAddress.trim()
                  });
                }
                setCompanyModalOpen(false);
              }}
            >
              {editingCompany ? 'Save' : 'Create Company'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Permanent Delete Confirmation (Owner/Admin unused only) */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Permanently delete "${confirmDelete?.name ?? ''}"?`}
        consequence="This unused Contact will be permanently deleted from the Organisation directory. This action cannot be undone."
        confirmLabel="Delete Permanently"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          if (confirmDelete.kind === 'person') {
            await onDeletePerson(confirmDelete.id);
          } else {
            await onDeleteCompany(confirmDelete.id);
          }
          setConfirmDelete(null);
          onClearSelection();
        }}
      />
    </div>
  );
};
