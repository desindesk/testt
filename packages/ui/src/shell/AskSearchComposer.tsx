import React, { useContext, useEffect, useRef, useState } from 'react';
import { AttachmentChip, fileSize, useImagePreview } from '../chat/ChatParts';
import { anchorPanelStart } from '../components/anchorPanel';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import { acceptedImageTypes, attachmentDetail, ComposerAttachmentsContext, type ComposerFile } from './composerAttachments';
import { Button } from '../components/Button';
import { AttachIcon, SearchIcon, SendIcon, Sparkle } from '../components/Icons';
import { LoadingSpinner } from '../components/Loading';
import { Input, Button as AntButton } from 'antd';

export interface AskSearchComposerProps {
  variant: 'home' | 'bottom' | 'dashboard';
  /** Which suggestions apply. Defaults to the Project set on a Project Dashboard. */
  scope?: 'workspace' | 'project';
  aiAvailable?: boolean;
  isSubmitting?: boolean;
  recentThreadTitle?: string | null;
  onResumeRecent?: () => void;
  onSubmitQuery: (query: string) => void | Promise<void>;
}

// The hint promises questions only when an AI service is there to answer them (UX-136).
const HINT = {
  workspace: { ai: 'Ask anything or search your workspace…', search: 'Search Projects, files, notes and people' },
  project: { ai: 'Ask or search this Project…', search: 'Search this Project' }
};
// Search matches words in names, notes and agendas. Keep these to lookups and overviews it can answer.
const WORKSPACE_PROMPTS = [
  'Find a drawing by file name…',
  'Find a task by title…',
  'Find a meeting by title or agenda…',
  'Search your project notes…',
  'Find a project document…',
  'Search across your projects…',
  'Brief Me',
  'What Needs Attention?'
];
const PROJECT_PROMPTS = [
  'Find a project drawing by name…',
  'Find a project task…',
  'Find a project meeting…',
  'Search project notes…',
  'Find a project document…'
];

/** The usual single row. It only gets its own box when attachments are listed above it. */
const ComposerRow: React.FC<{ stacked: boolean; children: React.ReactNode }> = ({ stacked, children }) => (
  <div className="cw-composer-row" data-stacked={stacked}>{children}</div>
);

const FilePreview: React.FC<{ item: ComposerFile; status: string; disabled: boolean; onRemove: () => void }> = ({ item, status, disabled, onRemove }) => (
  <AttachmentChip name={item.file.name} detail={attachmentDetail(item.file.name, fileSize(item.file.size), status)}
    previewUrl={useImagePreview(item.file)} onRemove={disabled ? undefined : onRemove} />
);

/**
 * Shared neutral Ask / Search composer (Home, Non-Home bottom, Active Conversation, Project Dashboard).
 * - Calm white surface with neutral control border and accessible Indigo focus ring (no spectral glow or rainbow borders).
 * - Circular soft-Violet right-arrow Send icon button matching approved specification.
 */
export const AskSearchComposer: React.FC<AskSearchComposerProps> = ({
  variant,
  scope = variant === 'dashboard' ? 'project' : 'workspace',
  aiAvailable = true,
  isSubmitting = false,
  recentThreadTitle,
  onResumeRecent,
  onSubmitQuery
}) => {
  const [value, setValue] = useState('');
  const [engaged, setEngaged] = useState(false);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const attachments = useContext(ComposerAttachmentsContext);
  const [files, setFiles] = useState<ComposerFile[]>([]);
  const [fileNotice, setFileNotice] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const attachMenu = useRef<HTMLDivElement>(null);
  useTemporaryOverlay(attachOpen, {
    contains: (path) => attachMenu.current !== null && path.includes(attachMenu.current),
    dismiss: (reason) => { setAttachOpen(false); if (reason === 'escape') attachMenu.current?.querySelector('button')?.focus(); }
  });
  const addFiles = (added: ComposerFile[]) => {
    if (!attachments || added.length === 0) return;
    if (!attachments.enabled) {
      setFileNotice(attachments.reason ?? 'Attachments are unavailable.');
      return;
    }
    const problems: string[] = [];
    const next = [...files];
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
    setFiles(next);
    setFileNotice(problems.join(' '));
    textareaRef.current?.focus();
  };
  const fromDevice = (list: Iterable<File>) => addFiles([...list].map((file) => ({ key: crypto.randomUUID(), file })));
  const openFilePicker = () => { setAttachOpen(false); fileInput.current?.click(); };
  const openImagePicker = () => { setAttachOpen(false); imageInput.current?.click(); };
  const imageTypes = attachments ? acceptedImageTypes(attachments.accept) : [];
  const pickExisting = (source: 'project' | 'library') => {
    if (!attachments?.pickFromWorkspace) return;
    setAttachOpen(false);
    // The picker shows its own reading progress and Cancel; chosen files arrive here once read.
    attachments.pickFromWorkspace(source).then(addFiles, (error: unknown) =>
      setFileNotice(error instanceof Error ? error.message : 'The file could not be read.'));
  };
  useWorkspaceShortcut('attachFile', Boolean(attachments?.enabled), openFilePicker);

  const submitting = isSubmitting || localSubmitting;
  const canSubmit = Boolean(value.trim()) && !submitting;

  const suggestions = scope === 'project' ? PROJECT_PROMPTS : WORKSPACE_PROMPTS;
  const defaultPlaceholder = HINT[scope][attachments?.enabled ? 'ai' : 'search'];
  const rotate = aiAvailable && !engaged && !value && !submitting && files.length === 0;
  const activePlaceholder = rotate && promptIndex > 0 ? suggestions[promptIndex - 1] ?? defaultPlaceholder : defaultPlaceholder;
  useEffect(() => {
    const input = textareaRef.current;
    if (!rotate || !input) return;
    let visible = false;
    let timer: number | undefined;
    const update = () => {
      window.clearInterval(timer);
      if (visible && document.visibilityState === 'visible' && document.hasFocus()) {
        timer = window.setInterval(() => {
          if (document.activeElement !== input) setPromptIndex((index) => (index + 1) % (suggestions.length + 1));
        }, 4000);
      }
    };
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      update();
    });
    observer.observe(input);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
    };
  }, [rotate, suggestions]);
  const permanentInputLabel =
    scope === 'project' ? 'Ask or search this Project' : 'Ask or search workspace';

  const autoSizeTextarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = variant === 'home' ? 112 : 84;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  };

  useEffect(() => {
    autoSizeTextarea(textareaRef.current);
  }, [value, variant]);

  const inFlight = useRef(false);
  const submitCurrent = async () => {
    const trimmed = value.trim();
    if (!trimmed || submitting || inFlight.current) return;
    inFlight.current = true;
    setLocalSubmitting(true);
    try {
      if (files.length && attachments) attachments.submit(trimmed, files);
      else await onSubmitQuery(trimmed);
      setValue('');
      setFiles([]);
      setFileNotice('');
      setEngaged(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    } catch {
      // Preserve entered text on recoverable failure
    } finally {
      inFlight.current = false;
      setLocalSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCurrent();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submitCurrent();
    }
  };

  const formClass = [
    'cw-composer',
    variant === 'home' ? 'cw-composer--home' : 'cw-composer--compact',
    variant === 'bottom' ? 'cw-bottom-composer-bar' : '',
    files.length || fileNotice ? 'cw-composer-files' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const composerForm = (
    <form
      onSubmit={handleSubmit}
      role="search"
      aria-label={permanentInputLabel}
      className={formClass}
      data-testid={`ask-search-composer-${variant}`}
      data-dragging={dragging || undefined}
      onDragOver={(e) => {
        if (!attachments || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = attachments.enabled ? 'copy' : 'none';
        setDragging(attachments.enabled);
      }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(e) => {
        if (!attachments || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(false);
        fromDevice(e.dataTransfer.files);
      }}
    >
      {files.length ? (
        <>
          <div className="cw-attachment-list" aria-label="Attached files">
            {files.map((item) => (
              <FilePreview key={item.key} item={item} status={submitting ? 'Sending…' : 'Ready'} disabled={submitting}
                onRemove={() => { setFiles((current) => current.filter((f) => f.key !== item.key)); setFileNotice(''); }} />
            ))}
          </div>
          <p className="cw-composer-note">
            {files.length === 1 ? 'This file' : 'These files'} and your question will be sent to {attachments?.providerName} for an answer. Creative Work OS does not keep a copy.
          </p>
        </>
      ) : null}
      {fileNotice ? <p role="alert" className="cw-composer-note">{fileNotice}</p> : null}
      <ComposerRow stacked={files.length > 0 || Boolean(fileNotice)}>
      {attachments?.enabled ? <Sparkle size={20} style={{ color: aiAvailable ? 'var(--cw-ai)' : 'var(--cw-text-secondary)', flexShrink: 0 }} />
        : <SearchIcon size={20} style={{ color: 'var(--cw-text-secondary)', flexShrink: 0 }} />}
      <div className={`cw-composer-input-wrap${rotate ? ' cw-composer-input-wrap--suggesting' : ''}`}>
        {rotate ? <span key={activePlaceholder} aria-hidden="true" className="cw-composer-suggestion">{activePlaceholder}</span> : null}
        <Input.TextArea
          variant="borderless"
          ref={(field) => { textareaRef.current = field?.resizableTextArea?.textArea ?? null; }}
          rows={1}
          maxLength={400}
          className="cw-composer-input"
          value={value}
          disabled={submitting}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setEngaged(true)}
          onBlur={() => setEngaged(false)}
          onPaste={(e) => {
            if (!attachments || e.clipboardData.files.length === 0) return;
            e.preventDefault();
            fromDevice([...e.clipboardData.files].map((f) => (/^image\.\w+$/.test(f.name)
              ? new File([f], `Screenshot ${new Date().toLocaleTimeString().replace(/:/g, '-')}.${f.type.split('/')[1]}`, { type: f.type }) : f)));
          }}
          placeholder={activePlaceholder}
          aria-label={permanentInputLabel}
        />
      </div>
      {attachments?.enabled ? (
        <div ref={attachMenu} style={{ position: 'relative', flexShrink: 0 }}>
          <AntButton type="text" className="cw-icon-button" data-testid="composer-attach" aria-label="Attach files" disabled={submitting} title={`Attach files (${workspaceShortcutLabel('attachFile')})`} aria-haspopup="menu" aria-expanded={attachOpen} onClick={() => setAttachOpen(!attachOpen)}>
            <AttachIcon />
          </AntButton>
          {attachOpen ? (
            <div ref={anchorPanelStart} role="menu" aria-label="Attach files" className="cw-menu-panel">
              <button type="button" role="menuitem" className="cw-menu-row" onClick={openFilePicker}>Attach File</button>
              {imageTypes.length ? <button type="button" role="menuitem" className="cw-menu-row" onClick={openImagePicker}>Attach Image</button> : null}
              {attachments.pickFromWorkspace ? (
                <>
                  <button type="button" role="menuitem" className="cw-menu-row" onClick={() => pickExisting('project')}>Select from Project Files</button>
                  <button type="button" role="menuitem" className="cw-menu-row" onClick={() => pickExisting('library')}>Select from Library</button>
                </>
              ) : null}
            </div>
          ) : null}
          <input ref={fileInput} type="file" multiple hidden tabIndex={-1} aria-hidden="true" data-testid="composer-file-input" accept={attachments.accept.join(',')}
            onChange={(e) => { fromDevice([...(e.target.files ?? [])]); e.target.value = ''; }} />
          {imageTypes.length ? (
            <input ref={imageInput} type="file" multiple hidden tabIndex={-1} aria-hidden="true" data-testid="composer-image-input" accept={imageTypes.join(',')}
              onChange={(e) => { fromDevice([...(e.target.files ?? [])]); e.target.value = ''; }} />
          ) : null}
        </div>
      ) : null}
      <AntButton
        type="text"
        htmlType="button"
        className="cw-composer-send"
        data-testid="ask-search-send-btn"
        aria-label="Send"
        title="Send"
        disabled={!canSubmit}
        onClick={() => void submitCurrent()}
      >
        {submitting ? (
          <LoadingSpinner size={15} label="Sending" />
        ) : (
          <SendIcon aria-hidden="true" style={{ fontSize: 18 }} />
        )}
      </AntButton>
      </ComposerRow>
    </form>
  );

  if (variant === 'home') {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 'var(--cw-home-search-max-width, 730px)',
          margin: '0 auto'
        }}
        onFocus={() => setEngaged(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setEngaged(false);
          }
        }}
      >
        {composerForm}
        {engaged && recentThreadTitle && onResumeRecent ? (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              left: 0,
              display: 'flex',
              justifyContent: 'flex-start'
            }}
          >
            <Button
              variant="ghost"
              data-testid="home-resume-conversation-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setEngaged(false);
                onResumeRecent();
              }}
            >
              Resume conversation: {recentThreadTitle}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return composerForm;
};
