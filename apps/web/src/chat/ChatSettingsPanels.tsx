import React, { useEffect, useState } from 'react';
import { Button, ListStatus, type ChatSettings, type ListLoadState } from '@cwos/ui';
import type { ChatNotifyMode } from '@cwos/domain';
import { getChatOrgSettings, updateChatOrgSettings, type ChatClient, type ChatOrgSettings } from './chatClient';

const panel: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', padding: 'var(--cw-space-4)', fontSize: '13px',
  border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-bg-surface)'
};
const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)', alignItems: 'center' };

function useSetting<T>(load: () => Promise<T>, save: (patch: Partial<T>) => Promise<T>) {
  const [value, setValue] = useState<T | null>(null);
  const [state, setState] = useState<ListLoadState>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    load().then((v) => { if (alive) { setValue(v); setState('ready'); } }, () => { if (alive) setState('error'); });
    return () => { alive = false; };
  }, [attempt]);
  return {
    value, state, error,
    retry: () => { setState('loading'); setAttempt((n) => n + 1); },
    update: (patch: Partial<T>) => {
      const previous = value;
      setError('');
      setValue((current) => (current ? { ...current, ...patch } : current));
      save(patch).then(setValue, (e: unknown) => {
        setValue(previous);
        setError(e instanceof Error ? e.message : 'Could not save.');
      });
    }
  };
}

/** Personal choices, shown in Profile preferences. */
export function ChatPreferences({ client }: { client: ChatClient }) {
  const { value, state, error, retry, update } = useSetting<ChatSettings>(client.settings, client.updateSettings);
  return (
    <section style={panel} aria-labelledby="chat-preferences-title">
      <h2 id="chat-preferences-title" style={{ margin: 0, fontSize: '14px' }}>Chat</h2>
      {!value ? <ListStatus state={state === 'ready' ? 'loading' : state} label="Chat preferences" onRetry={retry} /> : (
        <>
          <label style={row}>Notify me about
            <select value={value.notify} onChange={(e) => update({ notify: e.target.value as ChatNotifyMode })}>
              <option value="all">All messages</option>
              <option value="mentions">Mentions only</option>
              <option value="none">Nothing</option>
            </select>
          </label>
          <span style={{ color: 'var(--cw-text-secondary)' }}>Notifications never include message text. Muted conversations do not notify you.</span>
          <label style={row}>
            <input type="checkbox" checked={value.shareReadReceipts} onChange={(e) => update({ shareReadReceipts: e.target.checked })} />
            Share read receipts
          </label>
          <span style={{ color: 'var(--cw-text-secondary)' }}>When this is off, others do not see when you read messages, and you do not see when they do.</span>
        </>
      )}
      {error ? <span role="alert">{error}</span> : null}
    </section>
  );
}

const RETENTION = [null, 90, 365, 730, 1825] as const;

/** Organisation choices for Admins and Owners. The server enforces who may change them. */
export function ChatOrgSettingsPanel({ readOnly }: { readOnly: boolean }) {
  const { value, state, error, retry, update } = useSetting<ChatOrgSettings>(getChatOrgSettings, updateChatOrgSettings);
  const [pending, setPending] = useState<number | null | undefined>(undefined);
  const label = (days: number | null) => (days === null ? 'Keep until deleted' : days < 365 ? `${days} days` : `${days / 365} ${days === 365 ? 'year' : 'years'}`);
  const options = value && !RETENTION.includes(value.retentionDays as never) ? [...RETENTION, value.retentionDays] : [...RETENTION];
  return (
    <section style={panel} aria-labelledby="chat-org-title">
      <h2 id="chat-org-title" style={{ margin: 0, fontSize: '14px' }}>Chat</h2>
      {!value ? <ListStatus state={state === 'ready' ? 'loading' : state} label="Chat settings" onRetry={retry} /> : (
        <>
          <label style={row}>
            <input type="checkbox" checked={value.uploadsEnabled} disabled={readOnly || !value.storageConfigured} onChange={(e) => update({ uploadsEnabled: e.target.checked })} />
            Allow file uploads in Chat
          </label>
          <span style={{ color: 'var(--cw-text-secondary)' }}>
            {value.storageConfigured
              ? 'Uploaded files are encrypted and kept in the storage folder set up for this workspace. Sharing existing records and files never makes a copy.'
              : 'Not available yet. Whoever runs your Creative Work OS server needs to set a storage folder and encryption key first.'}
          </span>
          <label style={row}>Keep messages for
            <select value={String(pending === undefined ? value.retentionDays : pending)} disabled={readOnly}
              onChange={(e) => setPending(e.target.value === 'null' ? null : Number(e.target.value))}>
              {options.map((days) => <option key={String(days)} value={String(days)}>{label(days)}</option>)}
            </select>
            {pending !== undefined && pending !== value.retentionDays ? (
              <>
                <Button size="sm" variant={pending === null ? 'primary' : 'danger'} onClick={() => { update({ retentionDays: pending }); setPending(undefined); }}>
                  {pending === null ? 'Save' : `Delete messages older than ${label(pending)}`}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPending(undefined)}>Cancel</Button>
              </>
            ) : null}
          </label>
          <span style={{ color: 'var(--cw-text-secondary)' }}>
            Applies to every conversation, including direct messages. Admins and Owners cannot read direct or group conversations they are not part of.
          </span>
        </>
      )}
      {error ? <span role="alert">{error}</span> : null}
    </section>
  );
}
