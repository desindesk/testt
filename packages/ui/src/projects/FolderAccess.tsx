import React, { createContext, useContext, useEffect, useState } from 'react';
import { Checkbox, Radio, Switch } from 'antd';
import { Button } from '../components/Button';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { LoadingRows } from '../components/Loading';
import { Dialog } from '../components/Overlays';
import { showToast } from '../components/Toast';

export interface FolderAccess {
  name: string; everyone: boolean; membershipIds: string[]; teamIds: string[];
  /** Full Access, so they always open it. */
  always: string[];
  people: Array<{ membershipId: string; name: string; level: 'view' | 'edit' | 'full' | 'none' }>;
  teams: Array<{ id: string; name: string }>;
}
export type FolderAccessChoice = Pick<FolderAccess, 'everyone' | 'membershipIds' | 'teamIds'>;
export interface WindowsFolder { connectionId: string; at: string | null; unknown: string[]; missing: string[]; problem: string | null }

/** What the lists of files need to limit a folder. Missing where it cannot be done: offline, or in a read-only Organisation. */
export interface FolderAccessTools {
  open: (folder: { inclusionId: string; displayName: string }) => void;
  /** In the desktop app on Windows only: folders whose permissions follow the app, and the way to change that. */
  windows?: { folders: WindowsFolder[]; set: (connectionId: string, on: boolean) => Promise<void> };
}
const Tools = createContext<FolderAccessTools | null>(null);
export const FolderAccessProvider = Tools.Provider;
export const useFolderAccess = () => useContext(Tools);

const message = (cause: unknown) => (cause instanceof Error ? cause.message : 'That did not work. Try again.');
const LEVEL = { view: 'View', edit: 'Edit', full: 'Full Access', none: '' } as const;

/** Who can open one folder of a Project (owner, 2026-12-27). It can only take away what the Project gives, never add to it. */
export const FolderAccessDialog: React.FC<{ name: string; load: () => Promise<FolderAccess>; save: (choice: FolderAccessChoice) => Promise<FolderAccess>; onSaved: () => void; onClose: () => void }> = ({ name, load, save, onSaved, onClose }) => {
  const [access, setAccess] = useState<FolderAccess | null>(null);
  const [choice, setChoice] = useState<FolderAccessChoice>({ everyone: true, membershipIds: [], teamIds: [] });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    load().then((now) => { if (current) { setAccess(now); setChoice({ everyone: now.everyone, membershipIds: now.membershipIds, teamIds: now.teamIds }); } }, (cause) => { if (current) setProblem(message(cause)); });
    return () => { current = false; };
  }, []);
  const toggle = (list: 'membershipIds' | 'teamIds', id: string) => setChoice((now) => ({ ...now, [list]: now[list].includes(id) ? now[list].filter((one) => one !== id) : [...now[list], id] }));
  const submit = async () => {
    setBusy(true); setProblem('');
    try {
      const now = await save(choice);
      showToast(now.everyone ? `Everyone in this Project can open ${name}.` : `Only the people you chose can open ${name}.`);
      onSaved(); onClose();
    } catch (cause) { setProblem(message(cause)); setBusy(false); }
  };
  return (
    <Dialog open title={`Who can open “${name}”?`} onClose={onClose}>
      <div data-testid="folder-access" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
        {problem ? <SemanticBanner tone="error" announce title={problem} /> : null}
        {!access ? (problem ? null : <LoadingRows label="Loading who can open this folder" rowHeight={28} />) : (
          <>
            <Radio.Group value={choice.everyone ? 'all' : 'some'} onChange={(e) => setChoice((now) => ({ ...now, everyone: e.target.value === 'all' }))} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Radio value="all">Everyone in this Project</Radio>
              <Radio value="some">Only people I choose</Radio>
            </Radio.Group>
            {choice.everyone ? null : (
              <>
                <div className="cw-person-list" role="group" aria-label="People and Teams who can open it" style={{ maxHeight: 280, overflowY: 'auto' }}>
                  {access.teams.map((team) => <Checkbox key={team.id} className="cw-person-row" style={{ minHeight: 40 }} checked={choice.teamIds.includes(team.id)} onChange={() => toggle('teamIds', team.id)}>{team.name} <span style={{ color: 'var(--cw-text-secondary)' }}>· Team</span></Checkbox>)}
                  {access.people.map((person) => <Checkbox key={person.membershipId} className="cw-person-row" style={{ minHeight: 40 }} checked={choice.membershipIds.includes(person.membershipId)} onChange={() => toggle('membershipIds', person.membershipId)}>{person.name} <span style={{ color: 'var(--cw-text-secondary)' }}>· {LEVEL[person.level]}</span></Checkbox>)}
                  {access.teams.length + access.people.length === 0 ? <p className="cw-note" style={{ padding: '10px 14px' }}>Everyone in this Project has Full Access, so they all open every folder.</p> : null}
                </div>
                <p className="cw-note" style={{ margin: 0 }}>For everyone else this folder is not there: not in the list, in Search, on a Note or on a Board. What each person may do in it is what they may do in the Project.</p>
              </>
            )}
            {access.always.length ? <p className="cw-note" style={{ margin: 0 }}>Always open it, with Full Access: {access.always.join(', ')}.</p> : null}
          </>
        )}
        <div className="cw-dialog-actions"><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!access || busy} onClick={() => void submit()}>Save</Button></div>
      </div>
    </Dialog>
  );
};

/** In the list of folders of a section: whether Windows gives the same access as the app. */
export const WindowsAccessSwitch: React.FC<{ connectionId: string; name: string }> = ({ connectionId, name }) => {
  const windows = useFolderAccess()?.windows;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (!windows) return null;
  const state = windows.folders.find((one) => one.connectionId === connectionId);
  const without = state ? [...state.missing, ...state.unknown] : [];
  return (
    <div data-testid={`windows-access-${connectionId}`} style={{ flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--cw-text-secondary)' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Switch size="small" checked={Boolean(state)} loading={busy} aria-label={`Same access in Windows for ${name}`} onChange={(on) => {
          setBusy(true); setProblem('');
          windows.set(connectionId, on).catch((cause) => setProblem(message(cause))).finally(() => setBusy(false));
        }} />
        Same access in Windows
      </span>
      <span>{state ? 'Windows lets each person do in this folder what the app lets them do. It follows every change while the app is open on this computer.' : 'Off: someone who reaches this folder in Explorer can do there what Windows allows.'}</span>
      {without.length ? <span>Not in Windows yet, because this computer does not know their account: {without.join(', ')}. Set it in People, Manage Members.</span> : null}
      {problem || state?.problem ? <span role="alert" style={{ color: 'var(--cw-danger-text)' }}>{problem || state?.problem}</span> : null}
    </div>
  );
};
