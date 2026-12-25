import React, { useEffect, useId, useRef, useState } from 'react';
import { sanitizeRichTextHtml, validateSafeRichTextUrl } from '@cwos/domain';
import { BulletListIcon, NumberListIcon } from '../components/Icons';
import { Button } from '../components/Button';
import type { PersonChoice } from '../components/RemindWhom';
import { Input } from 'antd';

export interface RichTextViewProps {
  html: string;
  className?: string;
  testId?: string;
}

/**
 * Safe read-only renderer for lightweight rich-text HTML (About & Project Notes).
 * Sanitises through `@cwos/domain`'s allowlist before rendering.
 */
export const RichTextView: React.FC<RichTextViewProps> = ({ html, testId }) => {
  const safeHtml = sanitizeRichTextHtml(html);
  return (
    <div
      data-testid={testId}
      className="cw-richtext-view"
      style={{
        fontSize: '14px',
        lineHeight: 1.6,
        color: 'var(--cw-text-primary)',
        wordBreak: 'break-word'
      }}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
};

export interface RichTextEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel: string;
  testId?: string;
  minHeightPx?: number;
  /** A command for the selected text, or for the line the cursor is on. */
  lineAction?: { label: string; onRun: (text: string) => void };
  /** People who can be named with @. Naming tells them; it opens nothing for them. */
  mentions?: { load: () => Promise<PersonChoice[]>; onMention: (person: PersonChoice) => void };
}

/**
 * Lightweight, accessible rich-text editor supporting headings, bold, italic,
 * bulleted lists, numbered lists, and validated links (Product §§8.1, 9; UX §§21.3, 31.2).
 */
export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  onBlur,
  placeholder = 'Start writing…',
  disabled = false,
  ariaLabel,
  testId,
  minHeightPx = 140,
  lineAction,
  mentions
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const [linkPromptOpen, setLinkPromptOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      const safe = sanitizeRichTextHtml(value);
      if (el.innerHTML !== safe) {
        el.innerHTML = safe;
      }
      lastEmittedRef.current = value;
    }
  }, [value]);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const safe = sanitizeRichTextHtml(value);
    if (el.innerHTML !== safe) {
      el.innerHTML = safe;
    }
    // Mount initialization
  }, []);

  /** The selection, or the whole line without one. The last place in the text counts, so the button also works by keyboard. */
  const lineRef = useRef('');
  useEffect(() => {
    if (!lineAction) return;
    const remember = () => {
      const el = editorRef.current;
      const selection = window.getSelection();
      if (!el || !selection?.anchorNode || !el.contains(selection.anchorNode)) return;
      const chosen = selection.toString().trim();
      let block: Node | null = selection.anchorNode;
      while (block && block !== el && !(block instanceof HTMLElement && /^(P|DIV|LI|H[1-6]|BLOCKQUOTE)$/.test(block.tagName))) block = block.parentNode;
      lineRef.current = (chosen || (block === el ? selection.anchorNode.textContent : block?.textContent) || '').split('\n')[0]!.trim();
      setHasLine(Boolean(lineRef.current));
    };
    document.addEventListener('selectionchange', remember);
    return () => document.removeEventListener('selectionchange', remember);
  }, [lineAction]);
  const [hasLine, setHasLine] = useState(false);

  const emitCurrentHtml = () => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeRichTextHtml(el.innerHTML);
    lastEmittedRef.current = sanitized;
    onChange(sanitized);
  };

  const applyCommand = (command: string, arg?: string) => {
    if (disabled) return;
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    try {
      document.execCommand(command, false, arg);
    } catch {
      // Fallback for environments where execCommand is unavailable
    }
    emitCurrentHtml();
  };

  // Typing @ and a part of a name offers people, next to the cursor.
  const [people, setPeople] = useState<PersonChoice[] | null>(null);
  const [naming, setNaming] = useState<{ query: string; top: number; left: number } | null>(null);
  const [active, setActive] = useState(0);
  const listId = useId();
  const found = naming ? (people ?? []).filter((p) => p.displayName.toLowerCase().includes(naming.query.toLowerCase())).slice(0, 8) : [];
  const beforeCaret = () => {
    const selection = window.getSelection(), node = selection?.anchorNode;
    return node?.nodeType === Node.TEXT_NODE && editorRef.current?.contains(node) ? { node: node as Text, caret: selection!.anchorOffset } : null;
  };
  const watchMention = () => {
    if (!mentions) return;
    const at = beforeCaret();
    const match = at && /(?:^|\s)@([^\s@]*)$/.exec(at.node.data.slice(0, at.caret));
    if (!match) return setNaming(null);
    if (!people) {
      setPeople([]);
      mentions.load().then(setPeople, () => setPeople(null));
    }
    const range = document.createRange();
    range.setStart(at.node, at.caret - match[1]!.length - 1);
    range.setEnd(at.node, at.caret);
    const spot = range.getBoundingClientRect(), box = editorRef.current!.parentElement!.getBoundingClientRect();
    setActive(0);
    setNaming({ query: match[1]!, top: spot.bottom - box.top + 4, left: Math.max(8, Math.min(spot.left - box.left, box.width - 240)) });
  };
  const pickPerson = (person: PersonChoice) => {
    const at = beforeCaret();
    if (!at) return;
    const start = at.node.data.slice(0, at.caret).lastIndexOf('@');
    const range = document.createRange(), selection = window.getSelection()!;
    range.setStart(at.node, start);
    range.setEnd(at.node, at.caret);
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand('insertText', false, `@${person.displayName} `);
    setNaming(null);
    mentions!.onMention(person);
    emitCurrentHtml();
  };

  const handleInsertLink = () => {
    const safe = validateSafeRichTextUrl(linkUrl);
    if (!safe) {
      setLinkError('Enter a valid http://, https://, or mailto: URL.');
      return;
    }
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const text = linkLabel.trim() || safe;
    const escapedText = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const anchorHtml = `<a href="${safe}" target="_blank" rel="noopener noreferrer">${escapedText}</a>`;
    try {
      document.execCommand('insertHTML', false, anchorHtml);
    } catch {
      el.innerHTML = `${el.innerHTML} ${anchorHtml}`;
    }
    emitCurrentHtml();
    setLinkUrl('');
    setLinkLabel('');
    setLinkError(null);
    setLinkPromptOpen(false);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        border: '1px solid var(--cw-border-strong)',
        borderRadius: 'var(--cw-radius-md)',
        background: 'var(--cw-bg-surface)'
      }}
    >
      <div
        role="toolbar"
        aria-label={`${ariaLabel} formatting`}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '4px',
          padding: '6px 8px',
          borderBottom: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-md) var(--cw-radius-md) 0 0',
          background: 'var(--cw-bg-subtle)'
        }}
      >
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          onClick={() => applyCommand('formatBlock', '<h2>')}
        >
          Heading
        </Button>
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          onClick={() => applyCommand('formatBlock', '<h3>')}
        >
          Small heading
        </Button>
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          aria-label="Bold"
          title="Bold"
          onClick={() => applyCommand('bold')}
        >
          <strong>B</strong>
        </Button>
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          aria-label="Italic"
          title="Italic"
          onClick={() => applyCommand('italic')}
        >
          <em>I</em>
        </Button>
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          aria-label="Bulleted list"
          title="Bulleted list"
          onClick={() => applyCommand('insertUnorderedList')}
        >
          <BulletListIcon />
        </Button>
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          aria-label="Numbered list"
          title="Numbered list"
          onClick={() => applyCommand('insertOrderedList')}
        >
          <NumberListIcon />
        </Button>
        <Button
          variant="ghost"
          type="button"
          disabled={disabled}
          aria-label="Insert link"
          onClick={() => {
            setLinkPromptOpen((v) => !v);
            setLinkError(null);
          }}
        >
          Link
        </Button>
        {mentions ? (
          <Button variant="ghost" type="button" disabled={disabled} title="Name someone. They get a notification." onMouseDown={(e) => e.preventDefault()}
            onClick={() => { editorRef.current?.focus(); const at = beforeCaret(); document.execCommand('insertText', false, at && at.caret && !/\s$/.test(at.node.data.slice(0, at.caret)) ? ' @' : '@'); watchMention(); }}>@ Mention</Button>
        ) : null}
        {lineAction ? (
          <Button type="button" disabled={disabled || !hasLine} title={hasLine ? undefined : 'Place the cursor on a line first'} onMouseDown={(e) => e.preventDefault()}
            onClick={() => lineAction.onRun(lineRef.current)}>{lineAction.label}</Button>
        ) : null}
      </div>

      {linkPromptOpen ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 'var(--cw-space-2)',
            padding: 'var(--cw-space-2)',
            borderBottom: '1px solid var(--cw-border-subtle)',
            background: 'var(--cw-bg-canvas)'
          }}
        >
          <Input
            type="url"
            placeholder="https://example.com"
            aria-label="Link URL"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            style={{ flex: '1 1 180px', fontSize: '13px' }}
          />
          <Input
            type="text"
            placeholder="Link text (optional)"
            aria-label="Link text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            style={{ flex: '1 1 140px', fontSize: '13px' }}
          />
          <Button variant="primary" type="button" onClick={handleInsertLink}>
            Insert
          </Button>
          <Button variant="ghost" type="button" onClick={() => setLinkPromptOpen(false)}>
            Close
          </Button>
          {linkError ? (
            <div style={{ width: '100%', fontSize: '12px', color: 'var(--cw-status-danger)' }}>{linkError}</div>
          ) : null}
        </div>
      ) : null}

      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        data-testid={testId}
        contentEditable={!disabled}
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => { emitCurrentHtml(); watchMention(); }}
        {...(mentions ? { 'aria-autocomplete': 'list' as const, 'aria-controls': found.length ? listId : undefined, 'aria-activedescendant': found.length ? `${listId}-${active}` : undefined } : {})}
        onKeyDown={(event) => {
          if (!found.length) return;
          if (event.key === 'Escape') { event.stopPropagation(); setNaming(null); return; }
          const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
          if (!step && event.key !== 'Enter' && event.key !== 'Tab') return;
          event.preventDefault();
          if (step) setActive((active + step + found.length) % found.length);
          else pickPerson(found[active]!);
        }}
        onBlur={() => {
          setNaming(null);
          emitCurrentHtml();
          onBlur?.();
        }}
        style={{
          minHeight: `${minHeightPx}px`,
          padding: '10px 12px',
          outline: 'none',
          fontSize: '14px',
          lineHeight: 1.6,
          color: 'var(--cw-text-primary)',
          background: disabled ? 'var(--cw-bg-subtle)' : 'var(--cw-bg-surface)'
        }}
      />
      {found.length ? (
        <ul id={listId} role="listbox" aria-label="People" className="cw-mention-list" style={{ top: naming!.top, left: naming!.left }}>
          {found.map((person, index) => (
            <li key={person.membershipId} id={`${listId}-${index}`} role="option" aria-selected={index === active} onMouseDown={(event) => { event.preventDefault(); pickPerson(person); }}>{person.displayName}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
