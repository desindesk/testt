import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAT_MAX_ATTACHMENTS, CHAT_MAX_BODY, type ChatAttachment, type ChatCapabilities, type ChatMessage, type ChatParticipant } from '@cwos/domain';
import { anchorPanelStart } from '../components/anchorPanel';
import { AttachIcon, CloseIcon, EmojiIcon, SendIcon } from '../components/Icons';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import type { ChatApi, ChatDraft, ChatShareItem } from './chatApi';
import { AttachmentChip, EMOJI, fileSize, referenceLabel, useImagePreview } from './ChatParts';
import { Input, Button } from 'antd';

interface PendingFile {
  key: string;
  file: File;
  progress: number;
  error?: string;
  attachment?: ChatAttachment;
  abort: AbortController;
}

const FileChip: React.FC<{ item: PendingFile; onRemove: () => void }> = ({ item, onRemove }) => (
  <AttachmentChip name={item.file.name} previewUrl={useImagePreview(item.file)} error={item.error} onRemove={onRemove}
    progress={item.attachment ? undefined : item.progress} detail={item.attachment ? fileSize(item.file.size) : `Uploading ${Math.round(item.progress * 100)}%`} />
);

/** Unsent text survives switching conversations, for as long as Chat is loaded. */
const drafts = new Map<string, string>();

export const ChatComposer: React.FC<{
  api: ChatApi;
  conversationId: string;
  capabilities: ChatCapabilities | null;
  participants: ChatParticipant[];
  currentAccountId: string;
  replyTo: ChatMessage | null;
  editing: ChatMessage | null;
  references: ChatShareItem[];
  /** Files dropped anywhere on the conversation. */
  dropped: File[] | null;
  onDroppedHandled: () => void;
  onRemoveReference: (item: ChatShareItem) => void;
  onShareRecord: () => void;
  onOpenUploadSettings: () => void;
  onCancelContext: () => void;
  onSend: (draft: ChatDraft) => void;
  onSaveEdit: (body: string, mentions: string[]) => Promise<void>;
  onEditLast: () => void;
}> = ({
  api, conversationId, capabilities, participants, currentAccountId, replyTo, editing, references, dropped,
  onDroppedHandled, onRemoveReference, onShareRecord, onOpenUploadSettings, onCancelContext, onSend, onSaveEdit, onEditLast
}) => {
  const [body, setBody] = useState(() => drafts.get(conversationId) ?? '');
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [menu, setMenu] = useState<'attach' | 'emoji' | null>(null);
  const [notice, setNotice] = useState('');
  const [mention, setMention] = useState<{ start: number; query: string; index: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const mentioned = useRef(new Map<string, string>());
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);
  const live = useRef(files);
  live.current = files;

  const resize = () => {
    const node = input.current;
    if (!node) return;
    node.style.height = 'auto';
    // The border counts too, or one line already gets a scroll bar.
    node.style.height = `${Math.min(node.scrollHeight + node.offsetHeight - node.clientHeight, 160)}px`;
  };
  useLayoutEffect(resize, [body]);
  useEffect(() => { if (!editing) drafts.set(conversationId, body); }, [body, editing, conversationId]);
  const editingId = editing?.id ?? null;
  useEffect(() => {
    if (!editing) return;
    setBody(editing.body);
    for (const person of participants) if (editing.mentions.includes(person.accountId)) mentioned.current.set(person.accountId, person.displayName);
    input.current?.focus();
    return () => setBody(drafts.get(conversationId) ?? '');
    // Only a different message restarts editing; people loading later must not reset typed text.
  }, [editingId, conversationId]);
  useEffect(() => { if (replyTo) input.current?.focus(); }, [replyTo]);
  useEffect(() => () => {
    // Uploads that were never sent are released straight away; the server also clears leftovers daily.
    for (const item of live.current) {
      item.abort.abort();
      if (item.attachment) void api.discardUpload(item.attachment.id).catch(() => undefined);
    }
  }, [api]);

  useTemporaryOverlay(menu !== null, {
    contains: (path) => tools.current !== null && path.includes(tools.current),
    dismiss: (reason) => { setMenu(null); if (reason === 'escape') input.current?.focus(); }
  });

  const uploads = capabilities?.uploads;
  const addFiles = (added: File[]) => {
    if (added.length === 0) return;
    setNotice('');
    if (!uploads?.enabled) {
      setNotice(uploads?.reason ?? 'Uploading is unavailable.');
      return;
    }
    const room = CHAT_MAX_ATTACHMENTS - live.current.length - references.length;
    if (added.length > room) setNotice(`Add up to ${CHAT_MAX_ATTACHMENTS} attachments.`);
    for (const file of added.slice(0, Math.max(0, room))) {
      const item: PendingFile = { key: crypto.randomUUID(), file, progress: 0, abort: new AbortController() };
      const patch = (change: Partial<PendingFile>) => setFiles((current) => current.map((f) => (f.key === item.key ? { ...f, ...change } : f)));
      const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
      if (file.size > uploads.maxBytes) item.error = `Larger than ${fileSize(uploads.maxBytes)}`;
      else if (!uploads.accept.includes(extension)) item.error = 'This file type is not supported';
      setFiles((current) => [...current, item]);
      if (!item.error) {
        api.upload(conversationId, file, (progress) => patch({ progress }), item.abort.signal).then(
          (attachment) => patch({ attachment, progress: 1 }),
          (error: unknown) => { if (!item.abort.signal.aborted) patch({ error: error instanceof Error ? error.message : 'Upload failed' }); });
      }
    }
  };
  useEffect(() => {
    if (!dropped) return;
    addFiles(dropped);
    onDroppedHandled();
    // Runs once for each drop.
  }, [dropped]);
  const removeFile = (item: PendingFile) => {
    item.abort.abort();
    if (item.attachment) void api.discardUpload(item.attachment.id).catch(() => undefined);
    setFiles((current) => current.filter((f) => f.key !== item.key));
  };

  const uploading = files.some((f) => !f.attachment && !f.error);
  const broken = files.some((f) => f.error);
  const hasContent = Boolean(body.trim()) || files.some((f) => f.attachment) || references.length > 0;
  const canSend = editing ? Boolean(body.trim()) && !saving : hasContent && !uploading && !broken;

  const submit = async () => {
    if (!canSend) return;
    const mentions = [...mentioned.current].filter(([, name]) => body.includes(`@${name}`)).map(([id]) => id);
    if (editing) {
      setSaving(true);
      setNotice('');
      try {
        await onSaveEdit(body.trim(), mentions);
        onCancelContext();
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'The message could not be changed.');
      } finally {
        setSaving(false);
      }
      return;
    }
    onSend({ body: body.trim(), replyToId: replyTo?.id ?? null, mentions, attachments: files.flatMap((f) => f.attachment ?? []), references });
    // Sent files now belong to the message, so they must not be discarded with the composer.
    live.current = [];
    setFiles([]);
    setBody('');
    setNotice('');
    mentioned.current.clear();
    onCancelContext();
    input.current?.focus();
  };

  const people = mention
    ? participants.filter((p) => p.accountId !== currentAccountId && p.displayName.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 6)
    : [];
  const choose = (person: ChatParticipant) => {
    if (!mention) return;
    const end = mention.start + mention.query.length + 1;
    const next = `${body.slice(0, mention.start)}@${person.displayName} ${body.slice(end)}`;
    mentioned.current.set(person.accountId, person.displayName);
    setBody(next);
    setMention(null);
    const caret = mention.start + person.displayName.length + 2;
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(caret, caret); });
  };
  const insert = (text: string) => {
    const node = input.current;
    const start = node?.selectionStart ?? body.length;
    setBody(body.slice(0, start) + text + body.slice(node?.selectionEnd ?? start));
    requestAnimationFrame(() => { node?.focus(); node?.setSelectionRange(start + text.length, start + text.length); });
  };

  useWorkspaceShortcut('attachFile', Boolean(uploads?.enabled) && !editing, () => picker.current?.click());

  return (
    <div className="cw-chat-composer">
      {replyTo || editing ? (
        <div className="cw-chat-context">
          <span className="cw-chat-context-text">
            <strong>{editing ? 'Edit message' : `Reply to ${replyTo!.sender.displayName}`}</strong>
            {replyTo ? <span>{replyTo.body || 'Attachment'}</span> : null}
          </span>
          <Button type="text" className="cw-icon-button" aria-label={editing ? 'Cancel editing' : 'Cancel reply'} title="Cancel (Esc)" onClick={onCancelContext}><CloseIcon size={13} /></Button>
        </div>
      ) : null}
      {files.length || references.length ? (
        <div className="cw-attachment-list" aria-label="Attachments to send">
          {files.map((item) => <FileChip key={item.key} item={item} onRemove={() => removeFile(item)} />)}
          {references.map((ref) => (
            <AttachmentChip key={`${ref.kind}:${ref.id}`} name={ref.label} detail={referenceLabel(ref.kind)} onRemove={() => onRemoveReference(ref)} />
          ))}
        </div>
      ) : null}
      {notice ? <p role="alert" className="cw-chat-notice">{notice}</p> : null}
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {!editing ? (
          <div ref={tools} className="cw-chat-tools">
            <div>
              <Button type="text" className="cw-icon-button" aria-label="Add attachment" title={`Attach (${workspaceShortcutLabel('attachFile')})`} aria-haspopup="menu" aria-expanded={menu === 'attach'} onClick={() => setMenu(menu === 'attach' ? null : 'attach')}><AttachIcon /></Button>
              {menu === 'attach' ? (
                <div ref={anchorPanelStart} role="menu" aria-label="Add attachment" className="cw-menu-panel">
                  <button type="button" role="menuitem" className="cw-menu-row" disabled={!uploads?.enabled} title={uploads?.reason ?? undefined}
                    onClick={() => { setMenu(null); picker.current?.click(); }}>Upload a file</button>
                  <button type="button" role="menuitem" className="cw-menu-row" onClick={() => { setMenu(null); onShareRecord(); }}>File, Task or Project from here</button>
                  {uploads && !uploads.enabled ? <p className="cw-menu-note">{uploads.reason}</p> : null}
                  {uploads?.canTurnOn ? <button type="button" role="menuitem" className="cw-menu-row" onClick={() => { setMenu(null); onOpenUploadSettings(); }}>Turn on in Settings</button> : null}
                </div>
              ) : null}
            </div>
            <div className="cw-chat-emoji">
              <Button type="text" className="cw-icon-button" aria-label="Add emoji" title="Emoji" aria-haspopup="dialog" aria-expanded={menu === 'emoji'} onClick={() => setMenu(menu === 'emoji' ? null : 'emoji')}><EmojiIcon /></Button>
              {menu === 'emoji' ? (
                <div ref={anchorPanelStart} role="dialog" aria-label="Emoji" className="cw-menu-panel cw-emoji-grid">
                  {EMOJI.map((emoji) => <Button type="text" key={emoji} aria-label={emoji} onClick={() => insert(emoji)}>{emoji}</Button>)}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        <div className="cw-chat-input">
          {mention && people.length ? (
            <ul id="cw-chat-mentions" role="listbox" aria-label="Mention a person" className="cw-menu-panel cw-chat-mentions">
              {people.map((person, i) => (
                <li key={person.accountId} id={`cw-chat-mention-${i}`} role="option" aria-selected={i === mention.index} className="cw-menu-row"
                  onMouseDown={(event) => { event.preventDefault(); choose(person); }}>{person.displayName}</li>
              ))}
            </ul>
          ) : null}
          <Input.TextArea variant="borderless" ref={(field) => { input.current = field?.resizableTextArea?.textArea ?? null; }} rows={1} value={body} maxLength={CHAT_MAX_BODY} placeholder="Write a message" aria-label="Message"
            aria-autocomplete="list" aria-controls={mention && people.length ? 'cw-chat-mentions' : undefined}
            aria-activedescendant={mention && people.length ? `cw-chat-mention-${mention.index}` : undefined}
            onChange={(event) => {
              const next = event.target.value;
              setBody(next);
              const caret = event.target.selectionStart;
              const match = /(?:^|\s)@([^\s@]{0,30})$/u.exec(next.slice(0, caret));
              setMention(match ? { start: caret - match[1]!.length - 1, query: match[1]!, index: 0 } : null);
              if (next.trim() && Date.now() - lastTyping.current > 3000) {
                lastTyping.current = Date.now();
                void api.typing(conversationId).catch(() => undefined);
              }
            }}
            onBlur={() => setMention(null)}
            onPaste={(event) => {
              const pasted = [...event.clipboardData.files];
              if (!pasted.length) return;
              event.preventDefault();
              // A pasted screenshot has no useful name of its own.
              addFiles(pasted.map((f, i) => (/^image\.\w+$/.test(f.name)
                ? new File([f], `Screenshot ${new Date().toLocaleString().replace(/[/:,]/g, '-')}${i ? ` ${i + 1}` : ''}.${f.type.split('/')[1]}`, { type: f.type }) : f)));
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (mention && people.length) {
                const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
                if (step) { event.preventDefault(); setMention({ ...mention, index: (mention.index + step + people.length) % people.length }); return; }
                if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); choose(people[mention.index]!); return; }
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setMention(null); return; }
              }
              if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void submit(); }
              else if (event.key === 'Escape' && (editing || replyTo)) { event.preventDefault(); onCancelContext(); }
              else if (event.key === 'ArrowUp' && !body && !editing) { event.preventDefault(); onEditLast(); }
            }}
          />
        </div>
        <Button type="text" htmlType="submit" className="cw-composer-send" aria-label={editing ? 'Save message' : 'Send message'} title={editing ? 'Save (Enter)' : 'Send (Enter)'} disabled={!canSend}>
          <SendIcon style={{ fontSize: 18 }} />
        </Button>
      </form>
      <input ref={picker} type="file" multiple hidden aria-hidden="true" tabIndex={-1} accept={uploads?.accept.join(',')}
        onChange={(event) => { addFiles([...(event.target.files ?? [])]); event.target.value = ''; }} />
    </div>
  );
};
