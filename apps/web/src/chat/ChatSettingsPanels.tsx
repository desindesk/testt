import React, { useEffect, useRef, useState } from 'react';
import { Button, ListStatus, type ChatSettings, type ListLoadState } from '@cwos/ui';
import type { ChatNotifyMode } from '@cwos/domain';
import { getChatOrgSettings, updateChatOrgSettings, type ChatClient, type ChatOrgSettings } from './chatClient';
import { Select, Checkbox } from 'antd';

const panel: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', padding: 'var(--cw-space-5)', fontSize: '13px',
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
            <Select style={{ minWidth: 120 }} value={value.notify} onChange={(value: string) => update({ notify: value as ChatNotifyMode })}>
              <Select.Option value="all">All messages</Select.Option>
              <Select.Option value="mentions">Mentions only</Select.Option>
              <Select.Option value="none">Nothing</Select.Option>
            </Select>
          </label>
          <span style={{ color: 'var(--cw-text-secondary)' }}>Notifications never include message text. Muted conversations do not notify you.</span>
          <Checkbox checked={value.shareReadReceipts} onChange={(e) => update({ shareReadReceipts: e.target.checked })} style={row}>Share read receipts</Checkbox>
          <span style={{ color: 'var(--cw-text-secondary)' }}>When this is off, others do not see when you read messages, and you do not see when they do.</span>
        </>
      )}
      {error ? <span role="alert">{error}</span> : null}
    </section>
  );
}

const RETENTION = [null, 90, 365, 730, 1825] as const;

/** Organisation choices for Admins and Owners. The server enforces who may change them. */
export function ChatOrgSettingsPanel({ readOnly, reveal, onRevealed }: { readOnly: boolean; reveal: boolean; onRevealed: () => void }) {
  const { value, state, error, retry, update } = useSetting<ChatOrgSettings>(getChatOrgSettings, updateChatOrgSettings);
  const section = useRef<HTMLElement>(null);
  // Someone who came from Chat to turn uploads on sees that choice, not the top of the page.
  useEffect(() => {
    if (!reveal || !value) return;
    section.current?.scrollIntoView({ block: 'center' });
    section.current?.querySelector('input')?.focus({ preventScroll: true });
    onRevealed();
  }, [reveal, Boolean(value)]);
  const [pending, setPending] = useState<number | null | undefined>(undefined);
  const label = (days: number | null) => (days === null ? 'Keep until deleted' : days < 365 ? `${days} days` : `${days / 365} ${days === 365 ? 'year' : 'years'}`);
  const options = value && !RETENTION.includes(value.retentionDays as never) ? [...RETENTION, value.retentionDays] : [...RETENTION];
  return (
    <section ref={section} style={panel} aria-labelledby="chat-org-title">
      <h2 id="chat-org-title" style={{ margin: 0, fontSize: '14px' }}>Chat</h2>
      {!value ? <ListStatus state={state === 'ready' ? 'loading' : state} label="Chat settings" onRetry={retry} /> : (
        <>
          <Checkbox checked={value.uploadsEnabled} disabled={readOnly || !value.storageConfigured} onChange={(e) => update({ uploadsEnabled: e.target.checked })} style={row}>Allow file uploads in Chat</Checkbox>
          <span style={{ color: 'var(--cw-text-secondary)' }}>
            {value.storageConfigured
              ? 'Uploaded files are encrypted and kept in the storage folder set up for this workspace. Sharing existing records and files never makes a copy.'
              : 'Not available yet. Whoever runs your Creative Work OS server needs to set a storage folder and encryption key first.'}
          </span>
          <label style={row}>Keep messages for
            <Select style={{ minWidth: 120 }} value={String(pending === undefined ? value.retentionDays : pending)} disabled={readOnly}
              onChange={(value: string) => setPending(value === 'null' ? null : Number(value))}>
              {options.map((days) => <Select.Option key={String(days)} value={String(days)}>{label(days)}</Select.Option>)}
            </Select>
            {pending !== undefined && pending !== value.retentionDays ? (
              <>
                <Button variant={pending === null ? 'primary' : 'danger'} onClick={() => { update({ retentionDays: pending }); setPending(undefined); }}>
                  {pending === null ? 'Save' : `Delete messages older than ${label(pending)}`}
                </Button>
                <Button variant="ghost" onClick={() => setPending(undefined)}>Cancel</Button>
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
