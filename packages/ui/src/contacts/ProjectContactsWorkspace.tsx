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
import { ListStatus, type ListLoadState } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { Dialog, PopoverMenu } from '../components/Overlays';
import { SegmentedControl } from '../components/SegmentedControl';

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
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('');
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>('');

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

  // Reversible Undo banner for Remove from Project
  const [undoRemove, setUndoRemove] = useState<ProjectContactItem | null>(null);

  const allItems = useMemo(() => [...people, ...companies], [people, companies]);
  const isFiltered = Boolean(searchQuery.trim() || selectedRoleFilter || selectedCompanyFilter);

  const filtered = useMemo(
    () =>
      filterAndSortProjectContacts(allItems, {
        query: searchQuery,
        selectedRoles: selectedRoleFilter ? [selectedRoleFilter] : [],
        selectedCompanyIds: selectedCompanyFilter ? [selectedCompanyFilter] : [],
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
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '10px 12px',
          borderRadius: 'var(--cw-radius-sm)',
          border: '1px solid var(--cw-border-subtle)',
          background: 'var(--cw-bg-canvas)'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => onOpenContactDetails(item.contactKind, item.contactId)}
              style={{
                border: 'none',
                background: 'transparent',
                padding: 0,
                font: 'inherit',
                fontSize: '14px',
                fontWeight: 600,
                color: 'var(--cw-text-primary)',
                cursor: 'pointer'
              }}
            >
              {item.name}
            </button>
            {item.contactLifecycle === 'archived' ? <StatusPill tone="neutral">Archived</StatusPill> : null}
          </div>
          {item.projectRole ? (
            <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--cw-accent-text)' }}>
              Project Role: {item.projectRole}
            </div>
          ) : null}
          {secondary ? (
            <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{secondary}</div>
          ) : null}
        </div>

        {canEditProjectContacts ? (
          <PopoverMenu
            triggerLabel="⋯"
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
                onSelect: async () => {
                  await onRemoveProjectContact(item);
                  setUndoRemove(item);
                }
              }
            ]}
          />
        ) : null}
      </div>
    );
  };

  return (
    <div data-testid="project-contacts-workspace" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* Search, Filters & Sort */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
        <input
          type="search"
          aria-label="Search Project Contacts"
          placeholder="Search by Name, Company, Designation, or Project Role…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            flex: '1 1 240px',
            padding: '6px 10px',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-border-strong)',
            background: 'var(--cw-bg-surface)',
            font: 'inherit',
            fontSize: '13px'
          }}
        />
        <select
          aria-label="Filter by Project Role"
          value={selectedRoleFilter}
          onChange={(e) => setSelectedRoleFilter(e.target.value)}
          style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)', fontSize: '13px' }}
        >
          <option value="">All Roles</option>
          {distinctRoles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by Company"
          value={selectedCompanyFilter}
          onChange={(e) => setSelectedCompanyFilter(e.target.value)}
          style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)', fontSize: '13px' }}
        >
          <option value="">All Companies</option>
          {distinctCompanies.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort Project Contacts"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as ProjectContactsSortOption)}
          style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)', fontSize: '13px' }}
        >
          <option value="name">Sort: Name</option>
          <option value="project_role">Sort: Project Role</option>
        </select>
      </div>

      {/* Reversible Undo banner */}
      {undoRemove ? (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            borderRadius: 'var(--cw-radius-sm)',
            border: '1px solid var(--cw-border-strong)',
            background: 'var(--cw-bg-surface)',
            fontSize: '13px'
          }}
        >
          <span>Removed "{undoRemove.name}" from this Project (kept in Organisation Contacts).</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                await onAddExistingContact({
                  contactKind: undoRemove.contactKind,
                  contactId: undoRemove.contactId,
                  projectRole: undoRemove.projectRole
                });
                setUndoRemove(null);
              }}
            >
              Undo
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setUndoRemove(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      {/* 1. PEOPLE (Flat Section) */}
      {(!isFiltered || filtered.people.length > 0) ? (
        <section
          aria-label="Project People Contacts"
          data-testid="project-contacts-people-section"
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-3)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>People</h2>
            {canEditProjectContacts ? (
              <Button size="sm" variant="secondary" onClick={() => openAddModal('person')}>
                + Add Person
              </Button>
            ) : null}
          </div>
          {filtered.people.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="People" onRetry={onReload} />
          ) : filtered.people.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No external People added to this Project yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-3)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Companies</h2>
            {canEditProjectContacts ? (
              <Button size="sm" variant="secondary" onClick={() => openAddModal('company')}>
                + Add Company
              </Button>
            ) : null}
          </div>
          {filtered.companies.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="Companies" onRetry={onReload} />
          ) : filtered.companies.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No external Companies added to this Project yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
            size="sm"
            ariaLabel="Add contact mode"
            value={addMode}
            onChange={setAddMode}
            options={[
              { id: 'existing', label: 'Choose Existing' },
              { id: 'create', label: 'Create New Contact' }
            ]}
          />

          {addMode === 'existing' ? (
            <select
              value={selectedExistingId}
              onChange={(e) => setSelectedExistingId(e.target.value)}
              style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
            >
              <option value="">Select active Contact from directory…</option>
              {(addModalKind === 'person' ? directoryPeople : directoryCompanies)
                .filter((c) => c.lifecycle === 'active')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {'companyName' in c && c.companyName ? ` (${c.companyName})` : ''}
                  </option>
                ))}
            </select>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                This Contact will be saved to your Organisation's shared Contacts directory and added to this Project.
              </p>
              <input
                type="text"
                placeholder={addModalKind === 'person' ? 'Name *' : 'Company Name *'}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
              />
              {addModalKind === 'person' ? (
                <>
                  <input
                    type="text"
                    placeholder="Designation (optional)"
                    value={newDesignation}
                    onChange={(e) => setNewDesignation(e.target.value)}
                    style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
                  />
                  <select
                    value={newCompanyId}
                    onChange={(e) => setNewCompanyId(e.target.value)}
                    style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
                  >
                    <option value="">No Company (optional)</option>
                    {directoryCompanies
                      .filter((c) => c.lifecycle === 'active')
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
                  />
                </>
              ) : (
                <>
                  <input
                    type="text"
                    placeholder="Website (optional)"
                    value={newWebsite}
                    onChange={(e) => setNewWebsite(e.target.value)}
                    style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
                  />
                  <input
                    type="email"
                    placeholder="General email (optional)"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
                  />
                </>
              )}
            </>
          )}

          <input
            type="text"
            list="cw-project-role-suggestions"
            placeholder="Project Role (optional, e.g. Structural Consultant)"
            value={newProjectRole}
            onChange={(e) => setNewProjectRole(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <datalist id="cw-project-role-suggestions">
            {roleSuggestions.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button size="sm" variant="ghost" onClick={() => setAddModalKind(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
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
        title={`Edit Project Role — ${editingRoleItem?.name ?? ''}`}
        onClose={() => setEditingRoleItem(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <input
            type="text"
            list="cw-project-role-suggestions"
            placeholder="Project Role (optional)"
            value={editRoleValue}
            onChange={(e) => setEditRoleValue(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button size="sm" variant="ghost" onClick={() => setEditingRoleItem(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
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
    </div>
  );
};
