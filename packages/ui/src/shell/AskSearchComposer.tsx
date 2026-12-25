import React, { useContext, useEffect, useId, useRef, useState } from 'react';
import { Button as AntButton, Input } from 'antd';
import { AttachmentChip, fileSize, useImagePreview } from '../chat/ChatParts';
import { anchorPanelStart } from '../components/anchorPanel';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { useWorkspaceShortcut } from '../components/workspaceShortcuts';
import { ArrowRight, ArrowUpIcon, PlusIcon, SearchIcon, Sparkle, StopIcon } from '../components/Icons';
import { attachmentDetail, ComposerServicesContext, EMPTY_DRAFT, type ComposerDraft, type ComposerFile, type ComposerSuggestion } from './composerServices';

export interface AskSearchComposerProps {
  variant: 'home' | 'bottom' | 'dashboard';
  /** Under this name the unsent question is kept while the person is elsewhere. */
  draftKey?: string;
  /** An answer is being written in this conversation, so the arrow becomes Stop. */
  generating?: boolean;
  onStop?: () => void;
  onSubmit: (query: string, draft: ComposerDraft) => void;
}

const FilePreview: React.FC<{ item: ComposerFile; onRemove: () => void }> = ({ item, onRemove }) => (
  <AttachmentChip name={item.file.name} detail={attachmentDetail(item.file.name, fileSize(item.file.size), 'Ready')} previewUrl={useImagePreview(item.file)} onRemove={onRemove} />
);
const SUGGEST_AFTER_MS = 180;

/**
 * The one field for questions and searches: on Home, on a Project Dashboard and in the AI & Search window.
 * One line until there is more to show. What fits the typed words is offered while typing, and never stands in the way of it.
 */
export const AskSearchComposer: React.FC<AskSearchComposerProps> = ({ variant, draftKey, generating = false, onStop, onSubmit }) => {
  const services = useContext(ComposerServicesContext);
  const attachments = services?.attachments ?? null;
  const [draft, setDraftState] = useState<ComposerDraft>(() => (draftKey ? services?.drafts.get(draftKey) : undefined) ?? EMPTY_DRAFT);
  const latest = useRef(draft);
  const setDraft = (change: Partial<ComposerDraft> | ((now: ComposerDraft) => ComposerDraft)) => {
    latest.current = typeof change === 'function' ? change(latest.current) : { ...latest.current, ...change };
    // Written at once: sending can take this field off the page before it is drawn again.
    if (draftKey) services?.drafts.set(draftKey, latest.current);
    setDraftState(latest.current);
  };
  const { text, files, records } = draft;
  const [notice, setNotice] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [found, setFound] = useState<ComposerSuggestion[]>([]);
  const [listOpen, setListOpen] = useState(false);
  /** The marked line of the list. None is marked until an arrow key is used, so Enter always sends what was typed. */
  const [marked, setMarked] = useState(-1);
  const listId = useId();
  const field = useRef<HTMLTextAreaElement | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const attachMenu = useRef<HTMLDivElement>(null);
  const query = text.trim();
  const label = variant === 'dashboard' ? 'Ask or search this Project' : 'Ask or search workspace';
  const attached = files.length + records.length > 0;
  const suggesting = listOpen && query.length > 1 && !attached && Boolean(services);

  useTemporaryOverlay(attachOpen, {
    contains: (path) => attachMenu.current !== null && path.includes(attachMenu.current),
    dismiss: (reason) => { setAttachOpen(false); if (reason === 'escape') attachMenu.current?.querySelector('button')?.focus(); }
  });
  useTemporaryOverlay(suggesting, { contains: (path) => form.current !== null && path.includes(form.current), dismiss: () => { setListOpen(false); setMarked(-1); } });

  const suggest = services?.suggest;
  useEffect(() => {
    setMarked(-1);
    if (!suggesting || !suggest) { setFound([]); return; }
    const reading = new AbortController();
    // Only the last words typed are looked up, and an answer that comes late is dropped.
    const timer = window.setTimeout(() => suggest(query, variant === 'dashboard', reading.signal).then(
      (list) => { if (!reading.signal.aborted) setFound(list); },
      () => { if (!reading.signal.aborted) setFound([]); }), SUGGEST_AFTER_MS);
    return () => { window.clearTimeout(timer); reading.abort(); };
  }, [query, suggesting, suggest, variant]);

  const addFiles = (added: ComposerFile[]) => {
    if (!added.length) return;
    if (!attachments?.enabled) { setNotice(attachments?.reason ?? 'Files cannot be attached right now.'); return; }
    const problems: string[] = [];
    const next = [...latest.current.files];
    for (const item of added) {
      const { file } = item;
      const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
      if (next.some((f) => f.file.name === file.name && f.file.size === file.size)) continue;
      if (!attachments.accept.includes(extension)) problems.push(`${file.name} cannot be read by the AI service.`);
      else if (file.size === 0) problems.push(`${file.name} is empty.`);
      else if (file.size > attachments.maxFileBytes) problems.push(`${file.name} is larger than ${fileSize(attachments.maxFileBytes)}.`);
      else if (next.length >= attachments.maxFiles) { problems.push(`Attach up to ${attachments.maxFiles} files.`); break; }
      else if (next.reduce((sum, f) => sum + f.file.size, file.size) > attachments.maxTotalBytes) { problems.push(`Attachments can be up to ${fileSize(attachments.maxTotalBytes)} in total.`); break; }
      else next.push(item);
    }
    setDraft((now) => ({ ...now, files: next }));
    setNotice(problems.join(' '));
    field.current?.focus();
  };
  const fromDevice = (list: Iterable<File>) => addFiles([...list].map((file) => ({ key: crypto.randomUUID(), file })));
  const openFilePicker = () => { setAttachOpen(false); fileInput.current?.click(); };
  const openWorkspacePicker = () => {
    setAttachOpen(false);
    services?.attachFromWorkspace().then((chosen) => {
      if (chosen.records.length) setDraft((now) => ({ ...now, records: [...now.records, ...chosen.records.filter((r) => !now.records.some((known) => known.id === r.id))].slice(0, 10) }));
      addFiles(chosen.files);
      field.current?.focus();
    }, (error: unknown) => setNotice(error instanceof Error ? error.message : 'The file could not be read.'));
  };
  useWorkspaceShortcut('attachFile', Boolean(attachments?.enabled), openFilePicker);

  useEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 132)}px`;
  }, [text]);

  const submit = () => {
    // Read from what was written last, so a second Enter in the same moment finds an empty field.
    const now = latest.current, asked = now.text.trim();
    if (!asked || generating) return;
    setDraft(EMPTY_DRAFT);
    onSubmit(asked, { ...now, text: asked });
    setNotice(''); setFound([]); setListOpen(false);
  };
  const open = (suggestion: ComposerSuggestion) => { setDraft(EMPTY_DRAFT); setListOpen(false); suggestion.open(); };
  /** The first line asks. The records follow. */
  const lines = suggesting ? found.length + 1 : 0;
  const choose = (index: number) => { if (index === 0) submit(); else open(found[index - 1]!); };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (lines && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      setMarked((now) => (event.key === 'ArrowDown' ? (now + 1) % lines : (now <= 0 ? lines : now) - 1));
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (lines && marked >= 0) choose(marked); else submit();
    }
  };

  return (
    <form ref={form} role="search" aria-label={label} className={`cw-composer cw-composer--${variant}`} data-testid={`ask-search-composer-${variant}`} data-dragging={dragging || undefined}
      onSubmit={(event) => { event.preventDefault(); submit(); }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = attachments?.enabled ? 'copy' : 'none';
        setDragging(Boolean(attachments?.enabled));
      }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(event) => { if (!event.dataTransfer.types.includes('Files')) return; event.preventDefault(); setDragging(false); fromDevice(event.dataTransfer.files); }}>
      {attached ? (
        <>
          <div className="cw-attachment-list" aria-label="Attached to this question">
            {files.map((item) => <FilePreview key={item.key} item={item} onRemove={() => { setDraft((now) => ({ ...now, files: now.files.filter((f) => f.key !== item.key) })); setNotice(''); }} />)}
            {records.map((item) => <AttachmentChip key={item.id} name={item.name} detail={item.about} onRemove={() => setDraft((now) => ({ ...now, records: now.records.filter((r) => r.id !== item.id) }))} />)}
          </div>
          <p className="cw-composer-note">What you attach is sent with your question to {attachments?.providerName} for an answer. Creative Work OS does not keep a copy of files.</p>
        </>
      ) : null}
      {notice ? <p role="alert" className="cw-composer-note">{notice}</p> : null}
      {variant === 'bottom' ? (
        <>
          <Input.TextArea variant="borderless" ref={(input) => { field.current = input?.resizableTextArea?.textArea ?? null; }} rows={2} maxLength={400} className="cw-composer-input" value={text}
            placeholder="Ask AI or search..." aria-label={label} aria-autocomplete="list" aria-controls={suggesting ? listId : undefined} aria-activedescendant={marked >= 0 ? `${listId}-${marked}` : undefined}
            onChange={(event) => { setDraft({ text: event.target.value }); setListOpen(true); }} onKeyDown={onKeyDown}
            onPaste={(event) => {
              if (!event.clipboardData.files.length) return;
              event.preventDefault();
              fromDevice([...event.clipboardData.files].map((f) => (/^image\.\w+$/.test(f.name) ? new File([f], `Screenshot ${new Date().toLocaleTimeString().replace(/:/g, '-')}.${f.type.split('/')[1]}`, { type: f.type }) : f)));
            }} />
          <div className="cw-composer-footer">
            <div className="cw-composer-footer-left">
              <div ref={attachMenu} style={{ position: 'relative', flexShrink: 0 }}>
                <AntButton type="text" className="cw-icon-button" data-testid="composer-attach" aria-label="Attach" title="Attach" aria-haspopup="menu" aria-expanded={attachOpen} icon={<PlusIcon size={16} />} onClick={() => setAttachOpen(!attachOpen)} />
                {attachOpen ? (
                  <div ref={anchorPanelStart} role="menu" aria-label="Attach" className="cw-menu-panel">
                    <button type="button" role="menuitem" className="cw-menu-row" disabled={!attachments?.enabled} onClick={openFilePicker}>Add files and photos</button>
                    <button type="button" role="menuitem" className="cw-menu-row" disabled={!attachments?.enabled} onClick={openWorkspacePicker}>Attach from Workspace</button>
                    {attachments?.enabled ? null : <p className="cw-menu-note" data-testid="attach-reason">{attachments?.reason ?? 'Connect to the internet to attach something.'}</p>}
                  </div>
                ) : null}
                <input ref={fileInput} type="file" multiple hidden tabIndex={-1} aria-hidden="true" data-testid="composer-file-input" accept={attachments?.accept.join(',')} onChange={(event) => { fromDevice([...(event.target.files ?? [])]); event.target.value = ''; }} />
              </div>
            </div>
            <div className="cw-composer-footer-right">
              {generating ? <AntButton type="text" className="cw-composer-send" data-testid="ask-search-stop-btn" aria-label="Stop" title="Stop" icon={<StopIcon size={14} />} onClick={onStop} />
                : <AntButton type="text" className="cw-composer-send" data-testid="ask-search-send-btn" aria-label="Send" title="Send" disabled={!query} icon={<ArrowUpIcon size={14} />} onClick={submit} />}
            </div>
          </div>
        </>
      ) : (
        <div className="cw-composer-row">
          <div ref={attachMenu} style={{ position: 'relative', flexShrink: 0 }}>
            <AntButton type="text" className="cw-icon-button" data-testid="composer-attach" aria-label="Attach" title="Attach" aria-haspopup="menu" aria-expanded={attachOpen} icon={<PlusIcon size={16} />} onClick={() => setAttachOpen(!attachOpen)} />
            {attachOpen ? (
              <div ref={anchorPanelStart} role="menu" aria-label="Attach" className="cw-menu-panel">
                <button type="button" role="menuitem" className="cw-menu-row" disabled={!attachments?.enabled} onClick={openFilePicker}>Add files and photos</button>
                <button type="button" role="menuitem" className="cw-menu-row" disabled={!attachments?.enabled} onClick={openWorkspacePicker}>Attach from Workspace</button>
                {attachments?.enabled ? null : <p className="cw-menu-note" data-testid="attach-reason">{attachments?.reason ?? 'Connect to the internet to attach something.'}</p>}
              </div>
            ) : null}
            <input ref={fileInput} type="file" multiple hidden tabIndex={-1} aria-hidden="true" data-testid="composer-file-input" accept={attachments?.accept.join(',')} onChange={(event) => { fromDevice([...(event.target.files ?? [])]); event.target.value = ''; }} />
          </div>
          <Input.TextArea variant="borderless" ref={(input) => { field.current = input?.resizableTextArea?.textArea ?? null; }} rows={1} maxLength={400} className="cw-composer-input" value={text}
            placeholder="Ask or search your workspace..." aria-label={label} aria-autocomplete="list" aria-controls={suggesting ? listId : undefined} aria-activedescendant={marked >= 0 ? `${listId}-${marked}` : undefined}
            onChange={(event) => { setDraft({ text: event.target.value }); setListOpen(true); }} onKeyDown={onKeyDown}
            onPaste={(event) => {
              if (!event.clipboardData.files.length) return;
              event.preventDefault();
              fromDevice([...event.clipboardData.files].map((f) => (/^image\.\w+$/.test(f.name) ? new File([f], `Screenshot ${new Date().toLocaleTimeString().replace(/:/g, '-')}.${f.type.split('/')[1]}`, { type: f.type }) : f)));
            }} />
          {generating ? <AntButton type="text" className="cw-composer-send" data-testid="ask-search-stop-btn" aria-label="Stop" title="Stop" icon={<StopIcon size={16} />} onClick={onStop} />
            : <AntButton type="text" className="cw-composer-send" data-testid="ask-search-send-btn" aria-label="Send" title="Send" disabled={!query} icon={<ArrowRight size={16} />} onClick={submit} />}
        </div>
      )}
      {suggesting ? (
        <div className="cw-suggest-anchor">
          <ul ref={anchorPanelStart} id={listId} role="listbox" aria-label="Suggestions" className="cw-suggestions" style={{ width: form.current?.offsetWidth }} data-testid="ask-suggestions" onMouseDown={(event) => event.preventDefault()}>
            <li id={`${listId}-0`} role="option" aria-selected={marked === 0} data-testid="suggest-ask" onMouseEnter={() => setMarked(-1)} onClick={submit}>
              {services!.asks ? <Sparkle size={15} /> : <SearchIcon size={15} />}<span><strong>{services!.asks ? 'Ask AI' : 'Search for'}</strong> “{query}”</span>
            </li>
            {found.map((item, index) => (
              <li key={item.id} id={`${listId}-${index + 1}`} role="option" aria-selected={marked === index + 1} data-testid="suggest-record" onMouseEnter={() => setMarked(-1)} onClick={() => open(item)}>
                {item.icon}<span>{item.title}</span><small>{item.about}</small>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </form>
  );
};
