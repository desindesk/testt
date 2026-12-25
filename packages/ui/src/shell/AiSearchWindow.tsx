import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, Tooltip } from 'antd';
import { ArrowLeft, ArrowRight, ChatIcon, ChevronDown, MaximizeIcon, PlusIcon, RestoreIcon, SearchIcon, Sparkle } from '../components/Icons';
import { ConfirmDialog, PopoverMenu } from '../components/Overlays';
import { NameEditor } from '../projects/FileParts';
import type { AiMode } from './aiSession';

export interface AiConversationSummary {
  id: string;
  title: string;
  pinned: boolean;
  /** Everything said in it, for searching. */
  text: string;
}

export interface AiSearchWindowProps {
  mode: AiMode;
  conversations: AiConversationSummary[];
  activeId: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onRestore: () => void;
  onClose?: () => void;
  onGoHome?: () => void;
  onGoWorkspace?: () => void;
  /** The conversation, and the field for the next question. */
  children: React.ReactNode;
  composer: React.ReactNode;
}

const IconButton: React.FC<{ label: string; icon: React.ReactNode; onClick: () => void; testId?: string; pressed?: boolean }> = ({ label, icon, onClick, testId, pressed }) => (
  <Tooltip title={label}><Button type="text" className="cw-icon-button" aria-label={label} aria-pressed={pressed} data-testid={testId} icon={icon} onClick={onClick} /></Tooltip>
);

/**
 * The one window of AI & Search. It holds no conversation of its own: the app keeps them, so moving, minimizing or
 * maximizing the window never touches what is said or still being written in it.
 */
export const AiSearchWindow: React.FC<AiSearchWindowProps> = ({
  mode, conversations, activeId, onOpen, onNew, onRename, onPin, onDelete, onMinimize, onMaximize, onRestore, onGoHome, onGoWorkspace, children, composer
}) => {
  const frame = useRef<HTMLElement>(null);
  const shown = mode === 'floating' || mode === 'docked' || mode === 'maximized';
  const over = mode === 'floating' || mode === 'maximized';
  const [wide, setWide] = useState(false);
  // Beside a page there is little room, so the list starts closed there. What the person chose for either stays.
  const [listOpen, setListOpen] = useState<{ wide: boolean; beside: boolean }>({ wide: true, beside: false });
  const side = wide ? listOpen.wide : listOpen.beside;
  const setSide = (open: boolean) => setListOpen((now) => (wide ? { ...now, wide: open } : { ...now, beside: open }));
  const [searching, setSearching] = useState(false);
  const [find, setFind] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AiConversationSummary | null>(null);

  useEffect(() => {
    const element = frame.current;
    if (!shown || !element || typeof ResizeObserver === 'undefined') return;
    const measure = () => setWide(element.clientWidth >= 640);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [shown]);

  // The question can be typed as soon as the window is there. Leaving it gives the keyboard back to where it was.
  useEffect(() => {
    if (!shown) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    frame.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true });
    return () => { if (over && before?.isConnected) requestAnimationFrame(() => { if (document.activeElement === document.body) before.focus({ preventScroll: true }); }); };
  }, [shown, over, activeId]);

  useEffect(() => {
    if (!shown) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Beside a page Escape belongs to the page, unless the person is in the window.
      if (!over && !(event.target instanceof Node && frame.current?.contains(event.target))) return;
      // An open menu, list or dialog closes first.
      if (document.querySelector('.ant-modal-wrap:not([style*="display: none"])') || frame.current?.querySelector('[role="menu"], [role="listbox"]')) return;
      event.preventDefault();
      onMinimize();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [shown, over, onMinimize]);

  const wanted = find.trim().toLowerCase();
  const listed = useMemo(() => (wanted ? conversations.filter((item) => `${item.title}\n${item.text}`.toLowerCase().includes(wanted)) : conversations), [conversations, wanted]);
  const pinned = listed.filter((item) => item.pinned), others = listed.filter((item) => !item.pinned);
  const activeConversation = conversations.find((item) => item.id === activeId);
  const headerTitle = activeConversation?.title?.trim() || 'New AI chat';

  if (!shown) return null;

  const row = (item: AiConversationSummary) => (
    <li key={item.id} data-active={item.id === activeId} data-testid="ai-conversation-row">
      {renaming === item.id ? (
        <NameEditor label="Name of the conversation" name={item.title} folder isTaken={() => false} onSave={async (title) => onRename(item.id, title)} onDone={() => setRenaming(null)} />
      ) : (
        <button type="button" className="cw-ai-list-name" title={item.title} aria-current={item.id === activeId ? 'true' : undefined} onClick={() => { onOpen(item.id); if (!wide) setSide(false); }}>{item.title}</button>
      )}
      <PopoverMenu inRow triggerLabel="⋯" ariaLabel={`Actions for ${item.title}`} menuWidth={170} items={[
        { id: 'rename', label: 'Rename', onSelect: () => setRenaming(item.id) },
        { id: 'pin', label: item.pinned ? 'Unpin' : 'Pin', onSelect: () => onPin(item.id, !item.pinned) },
        { id: 'delete', label: 'Delete…', danger: true, onSelect: () => setDeleting(item) }
      ]} />
    </li>
  );

  return (
    <>
      {over ? <div className="cw-ai-backdrop" data-testid="ai-backdrop" aria-hidden="true" onClick={onMinimize} /> : null}
      {/* Beside a page it is a part of the page, so the page keeps its keys. */}
      <section ref={frame} role={over ? 'dialog' : 'complementary'} aria-modal={over || undefined} aria-label="AI & Search" className="cw-ai-window" data-testid="ai-search-window" data-mode={mode} data-wide={wide || undefined}>
        <header className="cw-ai-header" data-has-nav={Boolean(onGoHome || onGoWorkspace) || undefined}>
          <div className="cw-ai-header-left">
            <button
              type="button"
              className="cw-ai-title-trigger"
              data-testid="ai-toggle-sidebar"
              aria-expanded={side}
              aria-label={side ? 'Hide conversations' : 'Show conversations'}
              onClick={() => { setSide(!side); setSearching(false); setFind(''); }}
            >
              <span className="cw-ai-avatar" aria-hidden="true"><Sparkle size={13} /></span>
              <span className="cw-ai-title-text">{headerTitle}</span>
              <ChevronDown size={12} />
            </button>
          </div>
          {(onGoHome || onGoWorkspace) ? (
            <nav className="cw-ai-header-center" aria-label="Leave AI & Search">
              {onGoHome ? (
                <Button type="text" data-testid="ai-go-home" aria-label="Go to Home" title="Go to Home" onClick={onGoHome}>
                  <ArrowLeft size={13} />
                  <span>Go to Home</span>
                </Button>
              ) : null}
              {onGoWorkspace ? (
                <Button type="text" data-testid="ai-go-workspace" aria-label="Go to My Work" title="Go to My Work" onClick={onGoWorkspace}>
                  <span>Go to My Work</span>
                  <ArrowRight size={13} />
                </Button>
              ) : null}
            </nav>
          ) : null}
          <div className="cw-ai-header-actions">
            <IconButton label="New AI chat" testId="ai-new-chat-header" icon={<ChatIcon size={16} />} onClick={() => { onNew(); if (!wide) setSide(false); }} />
            <PopoverMenu
              triggerLabel="⋯"
              triggerTestId="ai-more-menu"
              align="end"
              menuWidth={210}
              ariaLabel="AI chat options"
              items={[
                { id: 'search', label: 'Search conversations', icon: <SearchIcon size={14} />, onSelect: () => { setSearching(true); setSide(true); } },
                ...(mode === 'maximized'
                  ? [{ id: 'restore', label: 'Dock to side', icon: <RestoreIcon size={14} />, onSelect: onRestore }]
                  : [{ id: 'maximize', label: 'Full screen', icon: <MaximizeIcon size={14} />, onSelect: onMaximize }])
              ]}
            />
            <IconButton
              label="Hide panel"
              testId="ai-minimize"
              icon={<span aria-hidden="true" style={{ fontSize: 16, lineHeight: 1, fontWeight: 500 }}>»</span>}
              onClick={onMinimize}
            />
          </div>
        </header>
        <div className="cw-ai-body">
          {side ? (
            <aside className="cw-ai-side" aria-label="Conversations" data-testid="ai-sidebar">
              {searching ? <Input autoFocus allowClear aria-label="Search conversations" placeholder="Search conversations" data-testid="ai-find" value={find} onChange={(event) => setFind(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setSearching(false); setFind(''); } }} /> : null}
              <Button block data-testid="ai-new-chat" icon={<PlusIcon size={13} />} onClick={() => { onNew(); if (!wide) setSide(false); }}>New chat</Button>
              <div className="cw-ai-lists">
                {pinned.length ? <section aria-label="Pinned" data-testid="ai-pinned"><h3>Pinned</h3><ul>{pinned.map(row)}</ul></section> : null}
                {others.length ? <section aria-label="Earlier conversations">{pinned.length ? <h3>Earlier</h3> : null}<ul>{others.map(row)}</ul></section> : null}
                {listed.length ? null : <p className="cw-ai-none">{wanted ? 'No conversation has these words.' : 'Your conversations stay here. Only you see them.'}</p>}
              </div>
              {/* Placeholder: the CWOS AI logo has not been supplied yet. Replace the icon when it is. */}
              <div className="cw-ai-logo" data-placeholder-logo="true"><Sparkle size={14} />CWOS AI</div>
            </aside>
          ) : null}
          <div className="cw-ai-main">
            {children}
            <div className="cw-ai-composer">{composer}</div>
          </div>
        </div>
      </section>
      <ConfirmDialog open={deleting !== null} title={`Delete “${deleting?.title ?? ''}”?`} consequence="The conversation and its answers are deleted for good. Nothing in your workspace changes." confirmLabel="Delete" destructive
        onCancel={() => setDeleting(null)} onConfirm={() => { if (deleting) onDelete(deleting.id); setDeleting(null); }} />
    </>
  );
};

const SEARCH_KEY = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? { text: '⌘ K', aria: 'Meta+K' } : { text: 'Ctrl K', aria: 'Control+K' };

/** Always there at the bottom right, on every page but Home, which has the field itself. Gives way only to the open window. */
export const AiSearchPill: React.FC<{ resume: boolean; onOpen: () => void }> = ({ resume, onOpen }) => (
  <button type="button" className="cw-ai-pill" data-testid="ai-search-pill" aria-label={resume ? 'Ask or search, resume conversation' : 'Ask or search'} aria-keyshortcuts={SEARCH_KEY.aria} aria-haspopup="dialog" onClick={onOpen}>
    {/* The sign itself: Ant Design has no sparkle, and the app draws no icons of its own. */}
    <span className="cw-ai-pill-sign" aria-hidden="true">✧</span><span>Ask or search</span><kbd>{SEARCH_KEY.text}</kbd>
  </button>
);
