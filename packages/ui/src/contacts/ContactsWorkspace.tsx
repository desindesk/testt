import { DuplicateControls, DuplicateReports, type ContactDuplicateActions } from './ContactDuplicates';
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
import { ConfirmDialog, PopoverMenu } from '../components/Overlays';
import { EmptyState } from '../components/DesignSystemPrimitives';
import { ArrowLeft, CopyIcon } from '../components/Icons';
import { SidePanel } from '../components/SidePanel';
import { showToast } from '../components/Toast';
import { useRemembered } from '../components/useRemembered';
import { useRowKeys } from '../components/useRowKeys';
import { Field } from '../tasks/TaskParts';
import { SegmentedControl } from '../components/SegmentedControl';
import { Input, Button as AntButton } from 'antd';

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
  list: 'people' | 'companies';
  onSelectList: (list: 'people' | 'companies') => void;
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
  duplicates: ContactDuplicateActions;
}

const letterOf = (name: string) => { const first = name.trim().charAt(0).toUpperCase(); return /[A-Z]/.test(first) ? first : '#'; };
const firstOfLetter = (list: Array<{ name: string }>, index: number) => { const letter = letterOf(list[index]!.name); return index === 0 || letterOf(list[index - 1]!.name) !== letter ? letter : null; };

/** Calls or writes with a click, and copies with the button beside it. */
export const Reach: React.FC<{ kind: 'phone' | 'email'; value?: string }> = ({ kind, value }) => value ? (
  <span className="cw-reach" onClick={(e) => e.stopPropagation()}>
    <a href={`${kind === 'phone' ? 'tel' : 'mailto'}:${kind === 'phone' ? value.replace(/[^+\d]/g, '') : encodeURIComponent(value).replace('%40', '@')}`}>{value}</a>
    <Button size="row" variant="ghost" aria-label={`Copy ${value}`} title="Copy" onClick={() => navigator.clipboard.writeText(value).then(() => showToast(`${value} copied`), () => showToast('It could not be copied.'))}><CopyIcon size={12} /></Button>
  </span>
) : null;
const ReachList: React.FC<{ kind: 'phone' | 'email'; values: string[] }> = ({ kind, values }) =>
  values.some(Boolean) ? <>{values.filter(Boolean).map((value) => <div key={value}><Reach kind={kind} value={value} /></div>)}</> : <>—</>;

const ContactRow: React.FC<{ id: string; name: string; quiet: string; archived: boolean; letter: string | null; cells: string[]; phone?: string; email?: string; onOpen: () => void }> = (p) => (
  <tr data-row={p.id} data-testid="contact-row" className="cw-task-row" id={p.letter ? `contact-letter-${p.letter}` : undefined} aria-label={p.name} onClick={p.onOpen}
    onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') { e.preventDefault(); p.onOpen(); } }}>
    <td style={{ height: 44 }}>
      <span style={{ fontWeight: 500 }}>{p.name}</span> {p.archived ? <StatusPill tone="neutral">Archived</StatusPill> : null}
      {p.quiet ? <div className="cw-narrow-only" style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>{p.quiet}</div> : null}
    </td>
    {p.cells.map((cell, index) => <td key={index} className="cw-wide-only">{cell}</td>)}
    <td><Reach kind="phone" value={p.phone} /></td>
    <td className="cw-wide-only"><Reach kind="email" value={p.email} /></td>
  </tr>
);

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
  list: activeTab,
  onSelectList: setActiveTab,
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
  onOpenProjectContacts,
  duplicates
}) => {
  const canMutate = orgLifecycle === 'active';
  const [viewLifecycle, setViewLifecycle] = useRemembered<ContactLifecycle>('contacts:lifecycle', 'active');
  const [searchQuery, setSearchQuery] = useRemembered('contacts:search', '');
  const keys = useRowKeys();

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
        return [p.name, p.designation, p.companyName ?? '', ...p.emails, ...p.phones].join(' ').toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [people, archivedPeople, viewLifecycle, searchQuery]);

  const visibleCompanies = useMemo(() => {
    const src = viewLifecycle === 'archived' ? archivedCompanies : companies;
    const q = searchQuery.trim().toLowerCase();
    return src
      .filter((c) => {
        if (!q) return true;
        return [c.name, c.website, c.generalEmail, c.phone].join(' ').toLowerCase().includes(q);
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
          <h1>Contacts</h1>
          <SegmentedControl
            ariaLabel="Contacts directory tabs"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'people', label: 'People' },
              { id: 'companies', label: 'Companies' }
            ]}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          <SegmentedControl
            mode="group"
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
              <Button variant="primary" data-testid="add-person-contact-btn" onClick={() => openAddPerson()}>
                + Add Person
              </Button>
            ) : (
              <Button variant="primary" data-testid="add-company-contact-btn" onClick={openAddCompany}>
                + Add Company
              </Button>
            )
          ) : null}
        </div>
      </div>

      {/* Search */}
      <Input
        type="search"
        aria-label="Search Contacts"
        placeholder={activeTab === 'people' ? 'Search by name, role, company, phone or email' : 'Search Companies'}
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        style={{ maxWidth: '420px', fontSize: '13px' }}
      />

      {/* Person Details View */}
      {canMutate && !selectedPersonDetails && !selectedCompanyDetails && (orgRole === 'owner' || orgRole === 'admin') ? (
        <DuplicateReports actions={duplicates} onMerged={onClearSelection}
          nameOf={(kind, id) => (kind === 'person' ? [...people, ...archivedPeople] : [...companies, ...archivedCompanies]).find((c) => c.id === id)?.name ?? null} />
      ) : null}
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
              <Button variant="ghost" onClick={onClearSelection}>
                <ArrowLeft size={14} /> Contacts
              </Button>
              <h2 className="cw-page-title">{selectedPersonDetails.person.name}</h2>
              {selectedPersonDetails.person.lifecycle === 'archived' ? (
                <StatusPill tone="neutral">Archived</StatusPill>
              ) : null}
            </div>
            {canMutate ? (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <Button variant="secondary" onClick={() => openEditPerson(selectedPersonDetails.person)}>
                  Edit
                </Button>
                <DuplicateControls kind="person" contact={selectedPersonDetails.person} others={people} role={orgRole} actions={duplicates} onMerged={() => void onSelectPerson(selectedPersonDetails.person.id)} />
                {selectedPersonDetails.person.lifecycle === 'archived' ? (
                  <Button variant="secondary" onClick={() => void onRestorePerson(selectedPersonDetails.person.id)}>
                    Restore
                  </Button>
                ) : evaluateContactArchiveEligibility({
                    actorRole: orgRole,
                    contactKind: 'person',
                    directProjectLinkCount: selectedPersonDetails.totalDirectProjectLinks
                  }).allowed ? (
                  <Button variant="ghost" onClick={() => void onArchivePerson(selectedPersonDetails.person.id)}>
                    Archive
                  </Button>
                ) : null}
                {evaluateContactPermanentDeleteEligibility({
                  actorRole: orgRole,
                  contactKind: 'person',
                  directProjectLinkCount: selectedPersonDetails.totalDirectProjectLinks
                }).allowed ? (
                  <PopoverMenu triggerLabel="⋯" ariaLabel={`More actions for ${selectedPersonDetails.person.name}`} items={[
                    { id: 'delete', label: 'Delete Permanently…', onSelect: () => setConfirmDelete({ kind: 'person', id: selectedPersonDetails.person.id, name: selectedPersonDetails.person.name }) }
                  ]} />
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
                  <AntButton type="text" onClick={() => void onSelectCompany(selectedPersonDetails.person.companyId!)}>
                    {selectedPersonDetails.person.companyName}
                  </AntButton>
                  {selectedPersonDetails.person.companyLifecycle === 'archived' ? (
                    <StatusPill tone="neutral">Archived</StatusPill>
                  ) : null}
                </>
              ) : (
                '—'
              )}
            </dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Email</dt>
            <dd style={{ margin: 0 }}><ReachList kind="email" values={selectedPersonDetails.person.emails} /></dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Phone</dt>
            <dd style={{ margin: 0 }}><ReachList kind="phone" values={selectedPersonDetails.person.phones} /></dd>
          </dl>

          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>Projects Associated</h3>
            {selectedPersonDetails.projectsAssociated.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Not in any Project you can open.</p>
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
              <Button variant="ghost" onClick={onClearSelection}>
                <ArrowLeft size={14} /> Contacts
              </Button>
              <h2 className="cw-page-title">{selectedCompanyDetails.company.name}</h2>
              {selectedCompanyDetails.company.lifecycle === 'archived' ? (
                <StatusPill tone="neutral">Archived</StatusPill>
              ) : null}
            </div>
            {canMutate ? (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {selectedCompanyDetails.company.lifecycle === 'active' ? (
                  <Button
                    variant="secondary"
                    onClick={() => openAddPerson(selectedCompanyDetails.company)}
                  >
                    + Add Person
                  </Button>
                ) : null}
                <Button variant="secondary" onClick={() => openEditCompany(selectedCompanyDetails.company)}>
                  Edit
                </Button>
                <DuplicateControls kind="company" contact={selectedCompanyDetails.company} others={companies} role={orgRole} actions={duplicates} onMerged={() => void onSelectCompany(selectedCompanyDetails.company.id)} />
                {selectedCompanyDetails.company.lifecycle === 'archived' ? (
                  <Button variant="secondary" onClick={() => void onRestoreCompany(selectedCompanyDetails.company.id)}>
                    Restore
                  </Button>
                ) : evaluateContactArchiveEligibility({
                    actorRole: orgRole,
                    contactKind: 'company',
                    directProjectLinkCount: selectedCompanyDetails.totalDirectProjectLinks,
                    linkedPeopleCount: selectedCompanyDetails.linkedPeople.length
                  }).allowed ? (
                  <Button variant="ghost" onClick={() => void onArchiveCompany(selectedCompanyDetails.company.id)}>
                    Archive
                  </Button>
                ) : null}
                {evaluateContactPermanentDeleteEligibility({
                  actorRole: orgRole,
                  contactKind: 'company',
                  directProjectLinkCount: selectedCompanyDetails.totalDirectProjectLinks,
                  linkedPeopleCount: selectedCompanyDetails.linkedPeople.length
                }).allowed ? (
                  <PopoverMenu triggerLabel="⋯" ariaLabel={`More actions for ${selectedCompanyDetails.company.name}`} items={[
                    { id: 'delete', label: 'Delete Permanently…', onSelect: () => setConfirmDelete({ kind: 'company', id: selectedCompanyDetails.company.id, name: selectedCompanyDetails.company.name }) }
                  ]} />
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
            <dd style={{ margin: 0 }}><ReachList kind="email" values={[selectedCompanyDetails.company.generalEmail]} /></dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Phone</dt>
            <dd style={{ margin: 0 }}><ReachList kind="phone" values={[selectedCompanyDetails.company.phone]} /></dd>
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
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Not in any Project you can open.</p>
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
      ) : (activeTab === 'people' ? visiblePeople : visibleCompanies).length === 0 ? (
        loadState !== 'ready' ? <ListStatus state={loadState} label="Contacts" rowHeight={44} onRetry={onReload} />
          : searchQuery.trim() ? <EmptyState title="No Contact matches" description={`Nothing found for “${searchQuery.trim()}”.`} action={<Button onClick={() => setSearchQuery('')}>Clear search</Button>} />
            : viewLifecycle === 'archived' ? <EmptyState title="No archived Contacts" description="Contacts you archive are kept here and can be restored." />
              : <EmptyState title={activeTab === 'people' ? 'No people yet' : 'No Companies yet'} description="Keep clients, consultants and suppliers here, with their phone and email."
                  action={canMutate ? <Button variant="primary" onClick={() => (activeTab === 'people' ? openAddPerson() : openAddCompany())}>{activeTab === 'people' ? 'Add Person' : 'Add Company'}</Button> : undefined} />
      ) : (
        <div className="cw-contact-list">
          <div {...keys} style={{ flex: 1, minWidth: 0 }}>
            <table className="cw-list-table" aria-label={activeTab === 'people' ? 'People' : 'Companies'}>
              <thead>
                <tr>
                  <th>Name</th>
                  {activeTab === 'people' ? <th className="cw-wide-only">Company</th> : null}
                  {activeTab === 'people' ? <th className="cw-wide-only">Role</th> : null}
                  <th>Phone</th>
                  <th className="cw-wide-only">Email</th>
                </tr>
              </thead>
              <tbody>
                {activeTab === 'people' ? visiblePeople.map((person, index) => (
                  <ContactRow key={person.id} id={person.id} name={person.name} archived={person.lifecycle === 'archived'} letter={firstOfLetter(visiblePeople, index)} onOpen={() => void onSelectPerson(person.id)}
                    quiet={[person.designation, person.companyName].filter(Boolean).join(' · ')} cells={[person.companyName ?? '', person.designation]} phone={person.phones[0]} email={person.emails[0]} />
                )) : visibleCompanies.map((company, index) => (
                  <ContactRow key={company.id} id={company.id} name={company.name} archived={company.lifecycle === 'archived'} letter={firstOfLetter(visibleCompanies, index)} onOpen={() => void onSelectCompany(company.id)}
                    quiet="" cells={[]} phone={company.phone} email={company.generalEmail} />
                ))}
              </tbody>
            </table>
          </div>
          {(activeTab === 'people' ? visiblePeople : visibleCompanies).length > 20 ? (
            <nav aria-label="Jump to a letter" className="cw-letters">
              {[...new Set((activeTab === 'people' ? visiblePeople : visibleCompanies).map((c) => letterOf(c.name)))].map((letter) => (
                <button key={letter} type="button" onClick={() => document.getElementById(`contact-letter-${letter}`)?.scrollIntoView({ block: 'center' })}>{letter}</button>
              ))}
            </nav>
          ) : null}
        </div>
      )}

      {/* Structured Add / Edit Person Dialog (Save / Cancel + Provisional Company + Duplicate Suggestions) */}
      {personModalOpen ? (
      <SidePanel title={editingPerson ? 'Edit Person' : 'New Person'} testId="contact-panel" onClose={() => { setPersonModalOpen(false); setProvisionalCompany(null); setCreatingProvisionalComp(false); }} dirty={pName !== (editingPerson?.name ?? '') || (!editingPerson && Boolean(pEmailsText || pPhonesText || pDesignation))}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Everyone in your Organisation sees this Contact.
          </p>

          {creatingProvisionalComp ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px', background: 'var(--cw-bg-subtle)', borderRadius: 'var(--cw-radius-md)' }}>
              <strong style={{ fontSize: '13px' }}>New Company. It is saved together with the person.</strong>
              <Field label="Company name *"><Input
                type="text"
                value={provName}
                onChange={(e) => setProvName(e.target.value)}
              /></Field>
              <Field label="Website"><Input
                type="text"
                value={provWebsite}
                onChange={(e) => setProvWebsite(e.target.value)}
              /></Field>
              <Field label="General email"><Input
                type="email"
                value={provEmail}
                onChange={(e) => setProvEmail(e.target.value)}
              /></Field>
              <Field label="Phone"><Input
                type="text"
                value={provPhone}
                onChange={(e) => setProvPhone(e.target.value)}
              /></Field>
              <div style={{ display: 'flex', gap: 'var(--cw-space-2)', justifyContent: 'flex-end' }}>
                <Button variant="ghost" onClick={() => setCreatingProvisionalComp(false)}>
                  Back
                </Button>
                <Button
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
                  Use this Company
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Field label="Name *"><Input
                type="text"
                aria-label="Person Name"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
              /></Field>
              <Field label="Role"><Input
                type="text"
                aria-label="Designation"
                value={pDesignation}
                onChange={(e) => setPDesignation(e.target.value)}
              /></Field>

              {/* Searchable Company picker */}
              <span style={{ color: 'var(--cw-text-secondary)', fontSize: '12px', marginBottom: '-8px' }}>Company</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <Input
                  type="text"
                  aria-label="Company picker"
                  placeholder="Type to find or create one"
                  value={pCompanyQuery}
                  onChange={(e) => {
                    setPCompanyQuery(e.target.value);
                    setPCompanyId(null);
                    setProvisionalCompany(null);
                  }}
                  
                />
                {provisionalCompany ? (
                  <div style={{ fontSize: '12px', color: 'var(--cw-accent-text)' }}>
                    New Company <strong>{provisionalCompany.name}</strong> is saved together with this person.
                  </div>
                ) : pCompanyQuery.trim() && !pCompanyId ? (
                  <div style={{ border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-sm)', padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {matchingActiveCompanies.map((c) => (
                      <Button
                        key={c.id}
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
                        <span>{c.name} (archived)</span>
                        <Button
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

              <Field label="Email"><Input
                type="text"
                placeholder="Separate several with a comma"
                value={pEmailsText}
                onChange={(e) => setPEmailsText(e.target.value)}
              /></Field>
              <Field label="Phone"><Input
                type="text"
                placeholder="Separate several with a comma"
                value={pPhonesText}
                onChange={(e) => setPPhonesText(e.target.value)}
              /></Field>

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
                  variant="ghost"
                  onClick={() => {
                    setPersonModalOpen(false);
                    setProvisionalCompany(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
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
                  {editingPerson ? 'Save' : 'Create'}
                </Button>
              </div>
            </>
          )}
        </div>
      </SidePanel>
      ) : null}

      {/* Structured Add / Edit Company Dialog */}
      {companyModalOpen ? (
      <SidePanel title={editingCompany ? 'Edit Company' : 'New Company'} testId="contact-panel" onClose={() => setCompanyModalOpen(false)} dirty={cName !== (editingCompany?.name ?? '')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Everyone in your Organisation sees this Contact.
          </p>
          <Field label="Company name *"><Input
            type="text"
            aria-label="Company Name"
            value={cName}
            onChange={(e) => setCName(e.target.value)}
          /></Field>
          <Field label="Description"><Input
            type="text"
            value={cDesc}
            onChange={(e) => setCDesc(e.target.value)}
          /></Field>
          <Field label="Website"><Input
            type="text"
            value={cWebsite}
            onChange={(e) => setCWebsite(e.target.value)}
          /></Field>
          <Field label="General email"><Input
            type="email"
            value={cEmail}
            onChange={(e) => setCEmail(e.target.value)}
          /></Field>
          <Field label="Phone"><Input
            type="text"
            value={cPhone}
            onChange={(e) => setCPhone(e.target.value)}
          /></Field>
          <Field label="Address"><Input
            type="text"
            value={cAddress}
            onChange={(e) => setCAddress(e.target.value)}
          /></Field>

          {companyDuplicates.length > 0 ? (
            <div style={{ padding: 'var(--cw-space-2)', borderRadius: 'var(--cw-radius-sm)', background: 'var(--cw-bg-subtle)', fontSize: '12px' }}>
              <strong>Possible existing Company:</strong>{' '}
              {companyDuplicates.map((d) => d.candidate.name).join(', ')}
            </div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="ghost" onClick={() => setCompanyModalOpen(false)}>
              Cancel
            </Button>
            <Button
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
              {editingCompany ? 'Save' : 'Create'}
            </Button>
          </div>
        </div>
      </SidePanel>
      ) : null}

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
