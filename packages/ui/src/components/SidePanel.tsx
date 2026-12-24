import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { SemanticBanner } from './DesignSystemPrimitives';
import { Button } from './Button';
import { CloseIcon } from './Icons';
import { useTemporaryOverlay } from './useTemporaryOverlay';

/** Set while a panel holds text that is not saved. Back and Forward ask through it before they leave. */
export const leaveGuard: { ask: ((leave: () => void) => void) | null } = { ask: null };

const FIRST_FIELD = 'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), [contenteditable="true"]';

/**
 * The one panel for a record beside a list: Task, Event, Meeting, Reminder, Contact and person.
 * 400 px at the right, a full page on phones. Focus goes in, Escape and × close it, and focus goes back.
 * With `dirty` it asks before unsaved text is lost. The list beside it stays usable.
 */
export const SidePanel: React.FC<{
  title: React.ReactNode;
  onClose: () => void;
  /** Something typed here is not saved yet. */
  dirty?: boolean;
  /** Buttons that stay visible at the bottom. */
  footer?: React.ReactNode;
  /** Extra buttons beside ×. */
  actions?: React.ReactNode;
  testId?: string;
  children: React.ReactNode;
}> = ({ title, onClose, dirty = false, footer, actions, testId, children }) => {
  const panel = useRef<HTMLElement>(null);
  const titleId = useId();
  const [asking, setAsking] = useState<(() => void) | null>(null);
  const close = () => (dirty ? setAsking(() => onClose) : onClose());
  useLayoutEffect(() => {
    if (!dirty) return;
    const ask = (leave: () => void) => setAsking(() => leave);
    leaveGuard.ask = ask;
    return () => { if (leaveGuard.ask === ask) leaveGuard.ask = null; };
  }, [dirty]);
  useTemporaryOverlay(true, { contains: () => true, dismiss: close });

  useLayoutEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = panel.current!;
    if (!node.contains(document.activeElement)) (node.querySelector<HTMLElement>(`.cw-side-panel-body :is(${FIRST_FIELD})`) ?? node).focus({ preventScroll: true });
    const root = document.documentElement;
    root.dataset.sidePanels = String(Number(root.dataset.sidePanels ?? 0) + 1);
    return () => {
      const left = Number(root.dataset.sidePanels ?? 1) - 1;
      if (left > 0) root.dataset.sidePanels = String(left);
      else delete root.dataset.sidePanels;
      // Only when focus was still in the panel, so a click elsewhere keeps its own focus.
      if (before?.isConnected && (document.activeElement === document.body || node.contains(document.activeElement))) before.focus({ preventScroll: true });
    };
  }, []);

  return (
    <aside ref={panel} role="dialog" aria-labelledby={titleId} tabIndex={-1} className="cw-side-panel" data-testid={testId}>
      <header>
        <h2 id={titleId}>{title}</h2>
        {actions}
        <Button variant="ghost" aria-label="Close" title="Close" onClick={close}><CloseIcon size={16} /></Button>
      </header>
      {asking ? (
        <SemanticBanner tone="warning" announce title="You have unsaved changes." action={(
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
            <Button autoFocus onClick={() => setAsking(null)}>Keep editing</Button>
            <Button onClick={() => { leaveGuard.ask = null; asking(); }}>Discard</Button>
          </div>
        )} />
      ) : null}
      <div className="cw-side-panel-body">{children}</div>
      {footer ? <footer>{footer}</footer> : null}
    </aside>
  );
};
