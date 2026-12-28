import { showToast } from '../components/Toast';
import { Reach } from './ContactsWorkspace';
import React, { useMemo, useState } from 'react';
import {
  CompanyContactSummary,
  OrganisationLifecycle,
  PersonContactSummary,
  ProjectAccessLevel,
  ProjectContactItem,
  ProjectContactsSortOption,
  ProjectLifecycle,
  filterAndSortProjectContacts
} from '@cwos/domain';
import { Button } from '../components/Button';
import { PageHead } from '../components/PageHead';
import { ViewHeading, ViewPanel, ViewSelect } from '../components/ViewPanel';
import { ChatMark } from '../chat/ChatParts';
import { useProvideHeaderSearch } from '../shell/headerSearch';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog, PopoverMenu } from '../components/Overlays';
import { DeleteIcon } from '../components/Icons';
import { SegmentedControl } from '../components/SegmentedControl';
import { Input, Select, Button as AntButton } from 'antd';

export interface ProjectContactsWorkspaceProps {
  loadState?: ListLoadState;
  onReload?: () => void;
  projectId: string;
  effectiveAccess: ProjectAccessLevel;
  orgLifecycle: OrganisationLifecycle;
  projectLifecycle: ProjectLifecycle;
  people: ProjectContactItem[];
  companies: ProjectContactItem[];
  roleSuggestions: string[];
  directoryPeople: PersonContactSummary[];
  directoryCompanies: CompanyContactSummary[];
  onAddExistingContact: (input: {
    contactKind: 'person' | 'company';
    contactId: string;
    projectRole: string;
  }) => Promise<void>;
  onCreateAndAddPerson: (input: {
    name: string;
    designation: string;
    companyId: string | null;
    emails: string[];
    phones: string[];
    projectRole: string;
  }) => Promise<void>;
  onCreateAndAddCompany: (input: {
    name: string;
    website: string;
    generalEmail: string;
    projectRole: string;
  }) => Promise<void>;
  onUpdateProjectRole: (associationId: string, projectRole: string) => Promise<void>;
  onRemoveProjectContact: (item: ProjectContactItem) => Promise<void>;
  onOpenContactDetails: (kind: 'person' | 'company', contactId: string) => void;
}

/**
 * Phase 11 — Project Contacts (Project → More → Contacts).
 * Authority: Product §7.4, §8; UX §37.3.
 *
 * Flat layout: People first (+ Add Person), Companies second (+ Add Company). Never nested!
 */
export const ProjectContactsWorkspace: React.FC<ProjectContactsWorkspaceProps> = ({
  loadState = 'ready',
  onReload,
  effectiveAccess,
  orgLifecycle,
  projectLifecycle,
  people,
  companies,
  roleSuggestions,
  directoryPeople,
  directoryCompanies,
  onAddExistingContact,
  onCreateAndAddPerson,
  onCreateAndAddCompany,
  onUpdateProjectRole,
  onRemoveProjectContact,
  onOpenContactDetails
}) => {
  const canEditProjectContacts =
    (effectiveAccess === 'edit' || effectiveAccess === 'full') &&
    orgLifecycle === 'active' &&
    projectLifecycle === 'active';

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ProjectContactsSortOption>('name');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string[]>([]);
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string[]>([]);

  // Add modal
  const [addModalKind, setAddModalKind] = useState<'person' | 'company' | null>(null);
  const [addMode, setAddMode] = useState<'existing' | 'create'>('existing');
  const [selectedExistingId, setSelectedExistingId] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newCompanyId, setNewCompanyId] = useState<string>('');
  const [newEmail, setNewEmail] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newProjectRole, setNewProjectRole] = useState('');

  // Edit Project Role modal
  const [editingRoleItem, setEditingRoleItem] = useState<ProjectContactItem | null>(null);
  const [editRoleValue, setEditRoleValue] = useState('');
  const [removingContact, setRemovingContact] = useState<ProjectContactItem | null>(null);

  const allItems = useMemo(() => [...people, ...companies], [people, companies]);
  const isFiltered = Boolean(searchQuery.trim() || selectedRoleFilter.length || selectedCompanyFilter.length);

  const filtered = useMemo(
    () =>
      filterAndSortProjectContacts(allItems, {
        query: searchQuery,
        selectedRoles: selectedRoleFilter,
        selectedCompanyIds: selectedCompanyFilter,
        sortBy
      }),
    [allItems, searchQuery, selectedRoleFilter, selectedCompanyFilter, sortBy]
  );

  const distinctRoles = useMemo(
    () =>
      Array.from(new Set(allItems.map((i) => i.projectRole.trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [allItems]
  );

  const distinctCompanies = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of allItems) {
      if (item.contactKind === 'company') map.set(item.contactId, item.name);
      else if (item.companyId && item.companyName) map.set(item.companyId, item.companyName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [allItems]);

  const openAddModal = (kind: 'person' | 'company') => {
    setAddModalKind(kind);
    setAddMode('existing');
    setSelectedExistingId('');
    setNewName('');
    setNewDesignation('');
    setNewCompanyId('');
    setNewEmail('');
    setNewWebsite('');
    setNewProjectRole('');
  };

  const renderRow = (item: ProjectContactItem) => {
    const secondary =
      item.contactKind === 'person'
        ? [item.designation, item.companyName].filter(Boolean).join(' · ')
        : '';
    return (
      <div
        key={item.associationId}
        data-testid={`project-contact-${item.associationId}`}
        className="cw-person-row"
        style={{ justifyContent: 'space-between' }}
      >
        <ChatMark kind={item.contactKind === 'person' ? 'direct' : 'company'} name={item.name} size={32} />
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', gap: '2px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AntButton type="text" style={{ height: 'auto', padding: 0, whiteSpace: 'normal', textAlign: 'start' }} onClick={() => onOpenContactDetails(item.contactKind, item.contactId)}>
              {item.name}
            </AntButton>
            {item.contactLifecycle === 'archived' ? <StatusPill tone="neutral">Archived</StatusPill> : null}
          </div>
          {item.projectRole ? (
            <div style={{ fontSize: '13px' }}>
              {item.projectRole}
            </div>
          ) : null}
          {item.phone || item.email ? <div className="cw-project-reach"><Reach kind="phone" value={item.phone} /><Reach kind="email" value={item.email} /></div> : null}
          {secondary ? (
            <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{secondary}</div>
          ) : null}
        </div>

        {canEditProjectContacts ? (
          <PopoverMenu
            triggerLabel="⋯"
            inRow
            ariaLabel={`Actions for ${item.name}`}
            items={[
              {
                id: 'edit-role',
                label: 'Edit Project Role',
                onSelect: () => {
                  setEditingRoleItem(item);
                  setEditRoleValue(item.projectRole);
                }
              },
              {
                id: 'remove',
                label: 'Remove from Project',
                danger: true,
                icon: <DeleteIcon size={14} />,
                deleteShortcut: true,
                onSelect: () => setRemovingContact(item)
              }
            ]}
          />
        ) : null}
      </div>
    );
  };

  useProvideHeaderSearch({ label: 'Search Project Contacts', testId: 'project-contacts-search', value: searchQuery, onChange: setSearchQuery });

  return (
    <div data-testid="project-contacts-workspace" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      <PageHead level={2} title="Contacts" about="project_contacts"
        tools={<>
          {canEditProjectContacts ? (
            <>
              <Button variant="primary" onClick={() => openAddModal('person')}>+ Add Person</Button>
              <Button variant="secondary" onClick={() => openAddModal('company')}>+ Add Company</Button>
            </>
          ) : null}
          <ViewPanel ariaLabel="Contacts view" testId="project-contacts-view" count={[selectedRoleFilter.length, selectedCompanyFilter.length].filter(Boolean).length}>
            <ViewSelect label="Sort" value={sortBy} onChange={(value) => setSortBy(value as ProjectContactsSortOption)} options={[['name', 'Name'], ['project_role', 'Project Role']]} />
            <ViewHeading>Filters</ViewHeading>
            <Select
              mode="multiple"
              maxTagCount="responsive"
              allowClear
              placeholder="All Roles"
              aria-label="Filter by Project Role"
              value={selectedRoleFilter}
              onChange={(value: string[]) => setSelectedRoleFilter(value)}
              style={{ width: '100%' }}
            >
              {distinctRoles.map((r) => (
                <Select.Option key={r} value={r}>
                  {r}
                </Select.Option>
              ))}
            </Select>
            <Select
              mode="multiple"
              maxTagCount="responsive"
              allowClear
              optionFilterProp="children"
              placeholder="All Companies"
              aria-label="Filter by Company"
              value={selectedCompanyFilter}
              onChange={(value: string[]) => setSelectedCompanyFilter(value)}
              style={{ width: '100%' }}
            >
              {distinctCompanies.map(([id, name]) => (
                <Select.Option key={id} value={id}>
                  {name}
                </Select.Option>
              ))}
            </Select>
          </ViewPanel>
        </>} />

      {/* 1. PEOPLE (Flat Section) */}
      {(!isFiltered || filtered.people.length > 0) ? (
        <section
          aria-label="Project People Contacts"
          data-testid="project-contacts-people-section"
          className="cw-list-part"
        >
          <h3>People</h3>
          {filtered.people.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="People" onRetry={onReload} />
          ) : filtered.people.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              Nobody from outside your studio yet, such as the client or an engineer.
            </p>
          ) : (
            <div className="cw-person-list">
              {filtered.people.map(renderRow)}
            </div>
          )}
        </section>
      ) : null}

      {/* 2. COMPANIES (Flat Section) */}
      {(!isFiltered || filtered.companies.length > 0) ? (
        <section
          aria-label="Project Company Contacts"
          data-testid="project-contacts-companies-section"
          className="cw-list-part"
        >
          <h3>Companies</h3>
          {filtered.companies.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="Companies" onRetry={onReload} />
          ) : filtered.companies.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No Company yet, such as the builder.
            </p>
          ) : (
            <div className="cw-person-list">
              {filtered.companies.map(renderRow)}
            </div>
          )}
        </section>
      ) : null}

      {/* Add Existing or Inline Create New Contact Modal */}
      <Dialog
        open={Boolean(addModalKind)}
        title={addModalKind === 'person' ? 'Add Person to Project' : 'Add Company to Project'}
        onClose={() => setAddModalKind(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <SegmentedControl
            mode="group"
            ariaLabel="Add contact mode"
            value={addMode}
            onChange={setAddMode}
            options={[
              { id: 'existing', label: 'Choose Existing' },
              { id: 'create', label: 'Create New Contact' }
            ]}
          />

          {addMode === 'existing' ? (
            <Select
              value={selectedExistingId}
              onChange={(value: string) => setSelectedExistingId(value)}
              style={{ minWidth: 120 }}
            >
              <Select.Option value="">Select active Contact from directory…</Select.Option>
              {(addModalKind === 'person' ? directoryPeople : directoryCompanies)
                .filter((c) => c.lifecycle === 'active')
                .map((c) => (
                  <Select.Option key={c.id} value={c.id}>
                    {c.name}
                    {'companyName' in c && c.companyName ? ` (${c.companyName})` : ''}
                  </Select.Option>
                ))}
            </Select>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                This Contact will be saved to your Organisation's shared Contacts directory and added to this Project.
              </p>
              <Input
                type="text"
                placeholder={addModalKind === 'person' ? 'Name *' : 'Company Name *'}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                
              />
              {addModalKind === 'person' ? (
                <>
                  <Input
                    type="text"
                    placeholder="Role, such as Contractor (optional)"
                    value={newDesignation}
                    onChange={(e) => setNewDesignation(e.target.value)}
                    
                  />
                  <Select
                    value={newCompanyId}
                    onChange={(value: string) => setNewCompanyId(value)}
                    style={{ minWidth: 120 }}
                  >
                    <Select.Option value="">No Company (optional)</Select.Option>
                    {directoryCompanies
                      .filter((c) => c.lifecycle === 'active')
                      .map((c) => (
                        <Select.Option key={c.id} value={c.id}>
                          {c.name}
                        </Select.Option>
                      ))}
                  </Select>
                  <Input
                    type="email"
                    placeholder="Email (optional)"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    
                  />
                </>
              ) : (
                <>
                  <Input
                    type="text"
                    placeholder="Website (optional)"
                    value={newWebsite}
                    onChange={(e) => setNewWebsite(e.target.value)}
                    
                  />
                  <Input
                    type="email"
                    placeholder="General email (optional)"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    
                  />
                </>
              )}
            </>
          )}

          <Input
            type="text"
            list="cw-project-role-suggestions"
            placeholder="Project Role (optional, e.g. Structural Consultant)"
            value={newProjectRole}
            onChange={(e) => setNewProjectRole(e.target.value)}
            
          />
          <datalist id="cw-project-role-suggestions">
            {roleSuggestions.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="ghost" onClick={() => setAddModalKind(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={addMode === 'existing' ? !selectedExistingId : !newName.trim()}
              onClick={async () => {
                if (!addModalKind) return;
                if (addMode === 'existing') {
                  await onAddExistingContact({
                    contactKind: addModalKind,
                    contactId: selectedExistingId,
                    projectRole: newProjectRole.trim()
                  });
                } else if (addModalKind === 'person') {
                  await onCreateAndAddPerson({
                    name: newName.trim(),
                    designation: newDesignation.trim(),
                    companyId: newCompanyId || null,
                    emails: newEmail.trim() ? [newEmail.trim()] : [],
                    phones: [],
                    projectRole: newProjectRole.trim()
                  });
                } else {
                  await onCreateAndAddCompany({
                    name: newName.trim(),
                    website: newWebsite.trim(),
                    generalEmail: newEmail.trim(),
                    projectRole: newProjectRole.trim()
                  });
                }
                setAddModalKind(null);
              }}
            >
              {addMode === 'create' ? 'Create & Add' : 'Add'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Edit Project Role Modal */}
      <Dialog
        open={Boolean(editingRoleItem)}
        title={`Role of ${editingRoleItem?.name ?? ''} in this Project`}
        onClose={() => setEditingRoleItem(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <Input
            type="text"
            list="cw-project-role-suggestions"
            placeholder="Project Role (optional)"
            value={editRoleValue}
            onChange={(e) => setEditRoleValue(e.target.value)}
            
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="ghost" onClick={() => setEditingRoleItem(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!editingRoleItem) return;
                await onUpdateProjectRole(editingRoleItem.associationId, editRoleValue.trim());
                setEditingRoleItem(null);
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={removingContact !== null}
        title={removingContact ? `Remove “${removingContact.name}” from this Project?` : 'Remove contact from Project?'}
        consequence="This contact will be removed from this Project. Their record in Organisation Contacts will remain untouched."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemovingContact(null)}
        onConfirm={async () => {
          if (!removingContact) return;
          const item = removingContact;
          await onRemoveProjectContact(item);
          setRemovingContact(null);
          showToast(`${item.name} removed from this Project. They stay in Contacts.`, () => onAddExistingContact({ contactKind: item.contactKind, contactId: item.contactId, projectRole: item.projectRole }));
        }}
      />
    </div>
  );
};
