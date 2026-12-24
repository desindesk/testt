import React, { useEffect, useMemo, useState } from 'react';
import { Input, Radio, Select } from 'antd';
import type { CompanyContactSummary, OrganisationRole, PersonContactSummary } from '@cwos/domain';
import { Button } from '../components/Button';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { ConfirmDialog, Dialog } from '../components/Overlays';
import { Field } from '../tasks/TaskParts';

type Kind = 'person' | 'company';
export interface DuplicateFlag { id: string; contactKind: Kind; primaryContactId: string; duplicateContactId: string; reason: string }
export interface MergeSide { id: string; name: string; fields: Record<string, string>; projects: Array<{ projectId: string; projectName: string; projectRole: string }> }
export interface ContactDuplicateActions {
  flags: DuplicateFlag[];
  onFlag: (kind: Kind, primaryContactId: string, duplicateContactId: string, reason: string) => Promise<void>;
  onDismissFlag: (flagId: string) => Promise<void>;
  onLoadSide: (kind: Kind, id: string) => Promise<MergeSide>;
  onMerge: (kind: Kind, input: { primaryContactId: string; duplicateContactId: string; resolvedFields: Record<string, string>; resolvedProjectRoles: Record<string, string> }) => Promise<void>;
}
const FIELD_NAMES: Record<string, string> = { name: 'Name', designation: 'Designation', description: 'Description', website: 'Website', generalEmail: 'Email', phone: 'Phone', address: 'Address' };
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'That did not work. Try again.');

/** Shows both Contacts side by side, asks only where they differ, and merges after a second confirmation (UX §37). */
const MergeDialog: React.FC<{ kind: Kind; primaryId: string; duplicateId: string; actions: ContactDuplicateActions; onClose: () => void; onMerged: () => void }> = ({ kind, primaryId, duplicateId, actions, onClose, onMerged }) => {
  const [sides, setSides] = useState<[MergeSide, MergeSide] | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const load = React.useRef(actions.onLoadSide);
  load.current = actions.onLoadSide;
  useEffect(() => {
    let current = true;
    Promise.all([load.current(kind, primaryId), load.current(kind, duplicateId)]).then((next) => { if (current) setSides(next); }, (cause: unknown) => { if (current) setError(messageOf(cause)); });
    return () => { current = false; };
  }, [kind, primaryId, duplicateId]);
  const differing = sides ? Object.keys(sides[0].fields).filter((key) => sides[0].fields[key] && sides[1].fields[key] && sides[0].fields[key] !== sides[1].fields[key]) : [];
  const clashes = sides ? sides[0].projects.flatMap((p) => { const other = sides[1].projects.find((o) => o.projectId === p.projectId); return other && other.projectRole !== p.projectRole ? [[p, other] as const] : []; }) : [];
  const choice = (label: string, first: string, second: string, value: string, onChange: (next: string) => void) => (
    <Field key={label} label={label}>
      <Radio.Group value={value} onChange={(e) => onChange(e.target.value as string)} aria-label={label}
        options={[{ value: first, label: first || 'Not set' }, { value: second, label: second || 'Not set' }]} />
    </Field>
  );
  return (
    <>
      <Dialog open={!confirming} title={kind === 'person' ? 'Merge people' : 'Merge companies'} onClose={onClose}
        description={kind === 'person' ? 'Email addresses, phone numbers and Projects of both are kept.' : 'People and Projects of both are kept. The people are not merged.'}>
        <div data-testid="contact-merge" style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
          {error ? <SemanticBanner tone="error" announce title={error} /> : null}
          {!sides && !error ? <span role="status">Loading both Contacts…</span> : null}
          {sides ? <span>“{sides[1].name}” becomes part of “{sides[0].name}”.</span> : null}
          {differing.length ? <strong>Which details are right?</strong> : null}
          {sides ? differing.map((key) => choice(FIELD_NAMES[key] ?? key, sides[0].fields[key]!, sides[1].fields[key]!, fields[key] ?? sides[0].fields[key]!, (next) => setFields((all) => ({ ...all, [key]: next })))) : null}
          {clashes.map(([a, b]) => choice(`Role in ${a.projectName}`, a.projectRole, b.projectRole, roles[a.projectId] ?? a.projectRole, (next) => setRoles((all) => ({ ...all, [a.projectId]: next }))))}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!sides} onClick={() => setConfirming(true)}>Merge…</Button>
          </div>
        </div>
      </Dialog>
      <ConfirmDialog open={confirming} destructive title={`Merge “${sides?.[1].name}” into “${sides?.[0].name}”?`} confirmLabel="Merge" consequence="This cannot be undone." onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          const resolvedFields = Object.fromEntries(differing.map((key) => [key, fields[key] ?? sides![0].fields[key]!]));
          const resolvedProjectRoles = Object.fromEntries(clashes.map(([a]) => [a.projectId, roles[a.projectId] ?? a.projectRole]));
          actions.onMerge(kind, { primaryContactId: primaryId, duplicateContactId: duplicateId, resolvedFields, resolvedProjectRoles }).then(onMerged, (cause: unknown) => setError(messageOf(cause)));
        }} />
    </>
  );
};

/** On a Contact: every Member can report a duplicate, and Owners and Admins can merge it. */
export const DuplicateControls: React.FC<{
  kind: Kind; contact: PersonContactSummary | CompanyContactSummary; others: Array<PersonContactSummary | CompanyContactSummary>;
  role: OrganisationRole; actions: ContactDuplicateActions; onMerged: () => void;
}> = ({ kind, contact, others, role, actions, onMerged }) => {
  const [mode, setMode] = useState<'flag' | 'merge' | null>(null);
  const [otherId, setOtherId] = useState<string>();
  const [reason, setReason] = useState('');
  const [merging, setMerging] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const isAdmin = role === 'owner' || role === 'admin';
  // People at different companies are different Contacts, even with the same name.
  const options = useMemo(() => others
    .filter((o) => o.id !== contact.id && (mode === 'flag' || kind === 'company' || (o as PersonContactSummary).companyId === (contact as PersonContactSummary).companyId))
    .map((o) => ({ value: o.id, label: [o.name, 'companyName' in o ? o.companyName : ''].filter(Boolean).join(' · ') })), [others, contact, mode, kind]);
  const close = () => { setMode(null); setOtherId(undefined); setReason(''); setError(null); };
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => { setReported(false); setMode('flag'); }}>{reported ? 'Reported' : 'Report duplicate'}</Button>
      {isAdmin ? <Button size="sm" variant="ghost" onClick={() => setMode('merge')}>Merge duplicate…</Button> : null}
      <Dialog open={mode !== null} title={mode === 'flag' ? 'Report duplicate' : 'Merge duplicate'} onClose={close}
        description={mode === 'flag' ? 'An Owner or Admin decides whether to merge them. Nothing changes now.' : kind === 'person' ? 'Only people at the same Company can be merged.' : 'Choose the Company that is the same as this one.'}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
          {error ? <SemanticBanner tone="error" announce title={error} /> : null}
          <Field label={`Same as ${contact.name}`}><Select showSearch optionFilterProp="label" aria-label="Duplicate Contact" placeholder="Choose a Contact" value={otherId} options={options} onChange={setOtherId} notFoundContent="No Contact to choose" /></Field>
          {mode === 'flag' ? <Field label="Reason"><Input maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></Field> : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={!otherId} onClick={() => {
              if (mode === 'merge') { setMerging(otherId!); close(); return; }
              actions.onFlag(kind, contact.id, otherId!, reason.trim()).then(() => { setReported(true); close(); }, (cause: unknown) => setError(messageOf(cause)));
            }}>{mode === 'flag' ? 'Report' : 'Compare'}</Button>
          </div>
        </div>
      </Dialog>
      {merging ? <MergeDialog kind={kind} primaryId={contact.id} duplicateId={merging} actions={actions} onClose={() => setMerging(null)} onMerged={() => { setMerging(null); onMerged(); }} /> : null}
    </>
  );
};

/** Reports waiting for an Owner or Admin. */
export const DuplicateReports: React.FC<{ actions: ContactDuplicateActions; nameOf: (kind: Kind, id: string) => string | null; onMerged: () => void }> = ({ actions, nameOf, onMerged }) => {
  const [merging, setMerging] = useState<DuplicateFlag | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = actions.flags.filter((flag) => nameOf(flag.contactKind, flag.primaryContactId) && nameOf(flag.contactKind, flag.duplicateContactId));
  if (!shown.length) return null;
  return (
    <section aria-label="Reported duplicates" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-md)', fontSize: '13px' }}>
      <strong>Reported duplicates ({shown.length})</strong>
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      {shown.map((flag) => (
        <div key={flag.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span>{nameOf(flag.contactKind, flag.primaryContactId)} and {nameOf(flag.contactKind, flag.duplicateContactId)}{flag.reason ? `: ${flag.reason}` : ''}</span>
          <span style={{ display: 'flex', gap: '8px' }}>
            <Button size="sm" variant="secondary" onClick={() => setMerging(flag)}>Compare</Button>
            <Button size="sm" variant="ghost" onClick={() => void actions.onDismissFlag(flag.id).catch((cause: unknown) => setError(messageOf(cause)))}>Not a duplicate</Button>
          </span>
        </div>
      ))}
      {merging ? <MergeDialog kind={merging.contactKind} primaryId={merging.primaryContactId} duplicateId={merging.duplicateContactId} actions={actions} onClose={() => setMerging(null)} onMerged={() => { setMerging(null); onMerged(); }} /> : null}
    </section>
  );
};
