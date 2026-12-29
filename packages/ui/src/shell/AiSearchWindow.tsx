import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, Button, Input, Tooltip } from 'antd';
import { ArrowLeft, ArrowRight, ChevronDown, CloseIcon, MaximizeIcon, MinimizeIcon, PlusIcon, RestoreIcon, SearchIcon, Sparkle } from '../components/Icons';
import { anchorPanelStart } from '../components/anchorPanel';
import { useNarrow } from '../components/useNarrow';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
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
  onClose?: () => void;
  onMaximize: () => void;
  onDock: () => void;
  /** Only while the window stands on Home. */
  onGoHome?: () => void;
  onGoMyWork?: () => void;
  /** The conversation, and the field for the next question. */
  children: React.ReactNode;
  composer: React.ReactNode;
}

const IconButton: React.FC<{ label: string; icon: React.ReactNode; onClick: () => void; testId?: string; pressed?: boolean; className?: string }> = ({ label, icon, onClick, testId, pressed, className }) => (
  <Tooltip title={label}><Button type="text" className={`cw-icon-button${className ? ` ${className}` : ''}`} aria-label={label} aria-pressed={pressed} data-testid={testId} icon={icon} onClick={onClick} /></Tooltip>
);

/**
 * The one window of AI & Search. It holds no conversation of its own: the app keeps them, so moving, hiding or
 * widening the window never touches what is said or still being written in it.
 */
const AI_WIDTH_STORAGE_KEY = 'cwos_ai_docked_width_v1';
const AI_MIN_WIDTH = 280;
const AI_MAX_WIDTH = 640;

function readSavedDockedWidth(): number | null {
  try {
    const raw = localStorage.getItem(AI_WIDTH_STORAGE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= AI_MIN_WIDTH && n <= AI_MAX_WIDTH ? n : null;
  } catch {
    return null;
  }
}

export const AiSearchWindow: React.FC<AiSearchWindowProps> = ({
  mode, conversations, activeId, onOpen, onNew, onRename, onPin, onDelete, onMinimize, onClose, onMaximize, onDock, onGoHome, onGoMyWork, children, composer
}) => {
  const frame = useRef<HTMLElement>(null);
  const shown = mode === 'floating' || mode === 'docked' || mode === 'maximized';
  const over = mode === 'floating' || mode === 'maximized';
  const narrow = useNarrow();
  const switcher = useRef<HTMLDivElement>(null);
  const [listOpen, setListOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [find, setFind] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AiConversationSummary | null>(null);
  const [dockedWidth, setDockedWidth] = useState<number | null>(() => readSavedDockedWidth());
  const [resizing, setResizing] = useState(false);

  // Sync user-chosen docked panel width to root CSS custom property so the page beside it adjusts smoothly.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (mode === 'docked' && !narrow && dockedWidth !== null) {
      const clamped = Math.min(dockedWidth, Math.max(AI_MIN_WIDTH, Math.floor(window.innerWidth * 0.55)));
      document.documentElement.style.setProperty('--cw-ai-docked', `${clamped}px`);
    } else {
      document.documentElement.style.removeProperty('--cw-ai-docked');
    }
    return () => {
      document.documentElement.style.removeProperty('--cw-ai-docked');
    };
  }, [mode, narrow, dockedWidth]);

  const commitDockedWidth = (next: number | null) => {
    setDockedWidth(next);
    try {
      if (next === null) localStorage.removeItem(AI_WIDTH_STORAGE_KEY);
      else localStorage.setItem(AI_WIDTH_STORAGE_KEY, String(next));
    } catch {
      // Optional preference
    }
  };

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'docked' || narrow) return;
    event.preventDefault();
    setResizing(true);
    const maxAllowed = Math.min(AI_MAX_WIDTH, Math.max(AI_MIN_WIDTH, Math.floor(window.innerWidth * 0.55)));
    let latest = dockedWidth ?? Math.round(frame.current?.getBoundingClientRect().width ?? 340);
    const onMove = (e: PointerEvent) => {
      latest = Math.max(AI_MIN_WIDTH, Math.min(maxAllowed, Math.round(window.innerWidth - e.clientX)));
      setDockedWidth(latest);
    };
    const onUp = () => {
      setResizing(false);
      commitDockedWidth(latest);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const openList = (search: boolean) => { setFind(''); setSearching(search); setListOpen(true); };
  useTemporaryOverlay(listOpen, {
    contains: (path) => switcher.current !== null && path.includes(switcher.current),
    dismiss: (reason) => { setListOpen(false); if (reason === 'escape') switcher.current?.querySelector('button')?.focus(); }
  });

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

  // Clicking anywhere on the page outside the AI window dismisses it without requiring the Close button.
  useEffect(() => {
    if (!shown) return;
    const onOutsidePointerDown = (event: PointerEvent) => {
      if (resizing || deleting !== null) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (frame.current?.contains(target)) return;
      if (target.closest('[data-testid="ai-search-pill"], .ant-modal-wrap, .ant-popover, .ant-dropdown, .ant-tooltip, .ant-select-dropdown')) return;
      onMinimize();
    };
    document.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => document.removeEventListener('pointerdown', onOutsidePointerDown, true);
  }, [shown, resizing, deleting, onMinimize]);

  const wanted = find.trim().toLowerCase();
  const listed = useMemo(() => (wanted ? conversations.filter((item) => `${item.title}\n${item.text}`.toLowerCase().includes(wanted)) : conversations), [conversations, wanted]);
  const pinned = listed.filter((item) => item.pinned), others = listed.filter((item) => !item.pinned);

  const title = conversations.find((item) => item.id === activeId)?.title ?? 'New AI chat';

  if (!shown) return null;

  const row = (item: AiConversationSummary) => (
    <li key={item.id} data-active={item.id === activeId} data-testid="ai-conversation-row">
      {renaming === item.id ? (
        <NameEditor label="Name of the conversation" name={item.title} folder isTaken={() => false} onSave={async (title) => onRename(item.id, title)} onDone={() => setRenaming(null)} />
      ) : (
        <button type="button" className="cw-ai-list-name" title={item.title} aria-current={item.id === activeId ? 'true' : undefined} onClick={() => { onOpen(item.id); setListOpen(false); }}>{item.title}</button>
      )}
      <PopoverMenu inRow triggerLabel="⋯" ariaLabel={`Actions for ${item.title}`} menuWidth={170} items={[
        { id: 'rename', label: 'Rename', onSelect: () => setRenaming(item.id) },
        { id: 'pin', label: item.pinned ? 'Unpin' : 'Pin', onSelect: () => onPin(item.id, !item.pinned) },
        { id: 'delete', label: 'Delete…', danger: true, onSelect: () => { setListOpen(false); setDeleting(item); } }
      ]} />
    </li>
  );

  return (
    <>
      {over ? <div className="cw-ai-backdrop" data-testid="ai-backdrop" aria-hidden="true" onClick={onMinimize} /> : null}
      {/* Beside a page it is a part of the page, so the page keeps its keys. */}
      <section ref={frame} role={over ? 'dialog' : 'complementary'} aria-modal={over || undefined} aria-label="AI & Search" className={`cw-ai-window${resizing ? ' cw-ai-resizing' : ''}`} data-testid="ai-search-window" data-mode={mode}>
        {mode === 'docked' && !narrow ? (
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Resize AI & Search panel"
            aria-valuemin={AI_MIN_WIDTH}
            aria-valuemax={AI_MAX_WIDTH}
            aria-valuenow={dockedWidth ?? 340}
            title="Drag to resize. Double-click to reset."
            data-testid="ai-resize-handle"
            className="cw-ai-resize-handle"
            onPointerDown={startResize}
            onDoubleClick={() => commitDockedWidth(null)}
            onKeyDown={(event) => {
              const cur = dockedWidth ?? Math.round(frame.current?.getBoundingClientRect().width ?? 340);
              if (event.key === 'ArrowLeft') {
                event.preventDefault();
                commitDockedWidth(Math.min(AI_MAX_WIDTH, cur + 24));
              } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                commitDockedWidth(Math.max(AI_MIN_WIDTH, cur - 24));
              } else if (event.key === 'Home') {
                event.preventDefault();
                commitDockedWidth(null);
              }
            }}
          />
        ) : null}
        <header className="cw-ai-header">
          <div ref={switcher} className="cw-ai-switcher">
            <Avatar size={26} className="cw-ai-avatar" icon={<Sparkle size={14} />} />
            <Button type="text" data-testid="ai-switcher" aria-haspopup="true" aria-expanded={listOpen} aria-label={`${title}, choose a conversation`} title={title} onClick={() => (listOpen ? setListOpen(false) : openList(false))}><span>{title}</span><ChevronDown size={11} /></Button>
            {listOpen ? (
              <aside ref={anchorPanelStart} className="cw-ai-side" aria-label="Conversations" data-testid="ai-sidebar">
                {searching ? <Input autoFocus allowClear prefix={<SearchIcon size={13} />} aria-label="Search conversations" placeholder="Search conversations" data-testid="ai-find" value={find} onChange={(event) => setFind(event.target.value)} /> : null}
                <div className="cw-ai-lists">
                  {pinned.length ? <section aria-label="Pinned" data-testid="ai-pinned"><h3>Pinned</h3><ul>{pinned.map(row)}</ul></section> : null}
                  {others.length ? <section aria-label="Earlier conversations">{pinned.length ? <h3>Earlier</h3> : null}<ul>{others.map(row)}</ul></section> : null}
                  {listed.length ? null : <p className="cw-ai-none">{wanted ? 'No conversation has these words.' : 'Your conversations stay here. Only you see them.'}</p>}
                </div>
              </aside>
            ) : null}
          </div>
          {onGoHome || onGoMyWork ? (
            <nav aria-label="Leave AI & Search">
              <Button type="text" data-testid="ai-go-home" aria-label="Go to Home" title="Go to Home" onClick={onGoHome}><ArrowLeft size={13} /><span>Go to Home</span></Button>
              <Button type="text" data-testid="ai-go-my-work" aria-label="Go to My Work" title="Go to My Work" onClick={onGoMyWork}><span>Go to My Work</span><ArrowRight size={13} /></Button>
            </nav>
          ) : <span />}
          <div className="cw-ai-header-actions">
            <IconButton label="New chat" testId="ai-new-chat" icon={<PlusIcon size={15} />} onClick={() => { onNew(); setListOpen(false); }} />
            <IconButton label="Search conversations" testId="ai-search-conversations" icon={<SearchIcon size={15} />} onClick={() => openList(true)} />
            <span className="cw-ai-header-divider" aria-hidden="true" />
            <div className="cw-ai-win-controls" role="group" aria-label="Window controls">
              <IconButton label="Minimize" testId="ai-minimize" icon={<MinimizeIcon size={14} />} onClick={onMinimize} />
              {!narrow ? (
                mode === 'maximized' ? (
                  <IconButton label="Restore down" testId="ai-dock" icon={<RestoreIcon size={14} />} onClick={onDock} />
                ) : (
                  <IconButton label="Maximize" testId="ai-maximize" icon={<MaximizeIcon size={14} />} onClick={onMaximize} />
                )
              ) : null}
              <IconButton label="Close" testId="ai-close" className="cw-ai-win-close" icon={<CloseIcon size={14} />} onClick={onClose ?? onMinimize} />
            </div>
          </div>
        </header>
        <div className="cw-ai-main">
          {children}
          <div className="cw-ai-composer">{composer}</div>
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
