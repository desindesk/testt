import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckIcon } from '../components/Icons';
import { MOTION_DURATIONS } from './motionTokens';

/**
 * Distinct motion action types so Create, Add, Delete, Archive, Restore, Duplicate,
 * Move, Rename, Complete, Reopen, Edit, Save, Assign, Pin, Unpin, Error, Retry,
 * and Sync are each visually distinguishable.
 */
export type MotionAction =
  | 'idle'
  | 'create'
  | 'add'
  | 'delete'
  | 'archive'
  | 'restore'
  | 'duplicate'
  | 'move'
  | 'rename'
  | 'complete'
  | 'reopen'
  | 'edit'
  | 'save'
  | 'assign'
  | 'pin'
  | 'unpin'
  | 'error'
  | 'retry'
  | 'sync';

export type PageTransitionDirection = 'forward' | 'back' | 'fade';

/** Reads OS `prefers-reduced-motion: reduce` and optional `data-reduced-motion="true"` on `<html>`. */
export function useReducedMotion(): boolean {
  const read = () => {
    if (typeof window === 'undefined') return false;
    if (document.documentElement.dataset.reducedMotion === 'true') return true;
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };
  const [reduced, setReduced] = useState<boolean>(read);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const onChange = () => setReduced(read());
    mq?.addEventListener?.('change', onChange);
    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(onChange)
        : null;
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-reduced-motion'] });
    return () => {
      mq?.removeEventListener?.('change', onChange);
      observer?.disconnect();
    };
  }, []);
  return reduced;
}

export interface PageTransitionProps {
  /** Stable key identifying the active destination/view (e.g. pathname or view id). */
  transitionKey: string;
  /** Navigation direction: forward (subtle upward/forward enter), back (subtle reverse enter), or fade. */
  direction?: PageTransitionDirection;
  className?: string;
  children: React.ReactNode;
}

/**
 * Animates only the changing page content inside the stable shell.
 * Never remounts children unnecessarily and never flashes a blank screen.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({
  transitionKey,
  direction = 'forward',
  className,
  children,
}) => {
  const prevKeyRef = useRef<string>(transitionKey);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    if (prevKeyRef.current === transitionKey) return;
    prevKeyRef.current = transitionKey;
    setAnimating(true);
    const timer = window.setTimeout(() => setAnimating(false), MOTION_DURATIONS.page + 30);
    return () => window.clearTimeout(timer);
  }, [transitionKey]);

  return (
    <div
      className={`cw-page-transition${animating ? ` cw-page-transition--${direction}` : ''}${className ? ` ${className}` : ''}`}
      data-transition-key={transitionKey}
      data-transition-direction={direction}
    >
      {children}
    </div>
  );
};

export interface CollapseTransitionProps {
  open: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Smooth height collapse/expand using CSS grid-template-rows (0fr -> 1fr)
 * without causing layout jumping or requiring fixed max-height hacks.
 */
export const CollapseTransition: React.FC<CollapseTransitionProps> = ({ open, className, children }) => (
  <div
    className={`cw-collapse${open ? ' cw-collapse--open' : ''}${className ? ` ${className}` : ''}`}
    data-open={open ? 'true' : 'false'}
    aria-hidden={!open || undefined}
  >
    <div className="cw-collapse-inner">{children}</div>
  </div>
);

export interface MotionItemProps extends React.HTMLAttributes<HTMLDivElement> {
  action?: MotionAction;
  children: React.ReactNode;
}

/**
 * Applies the canonical motion class for a record lifecycle or interaction state.
 */
export const MotionItem: React.FC<MotionItemProps> = ({ action = 'idle', className, children, ...rest }) => (
  <div
    className={`${action !== 'idle' ? `cw-motion-${action}` : ''}${className ? ` ${className}` : ''}`.trim() || undefined}
    data-motion-action={action !== 'idle' ? action : undefined}
    {...rest}
  >
    {children}
  </div>
);

/**
 * Tracks transient motion actions for record IDs (e.g. newly created, archived,
 * restored, completed, renamed, duplicated, error) and automatically clears them
 * after their canonical duration so animations never get stuck.
 */
export function useRecordMotion() {
  const [states, setStates] = useState<Record<string, MotionAction>>({});
  const timersRef = useRef<Map<string, number>>(new Map());

  const trigger = useCallback((id: string, action: MotionAction, durationMs?: number) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) window.clearTimeout(existing);
    setStates((prev) => ({ ...prev, [id]: action }));

    const ms =
      durationMs ??
      (action === 'delete'
        ? MOTION_DURATIONS.delete
        : action === 'archive'
          ? MOTION_DURATIONS.archive
          : action === 'restore'
            ? MOTION_DURATIONS.restore
            : action === 'create' || action === 'add' || action === 'duplicate'
              ? MOTION_DURATIONS.create
              : action === 'complete' || action === 'save' || action === 'rename'
                ? MOTION_DURATIONS.success
                : MOTION_DURATIONS.popover);

    const timer = window.setTimeout(() => {
      timersRef.current.delete(id);
      setStates((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, ms + 40);
    timersRef.current.set(id, timer);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const getAction = useCallback((id: string): MotionAction => states[id] ?? 'idle', [states]);
  const getClassName = useCallback(
    (id: string): string => {
      const action = states[id];
      return action && action !== 'idle' ? `cw-motion-${action}` : '';
    },
    [states]
  );

  return { states, trigger, getAction, getClassName };
}

export interface SavedIndicatorProps {
  /** Current save state: idle, saving, saved, or error. */
  state: 'idle' | 'saving' | 'saved' | 'error';
  label?: string;
  className?: string;
}

/**
 * Subtle inline saved/saving indicator with animated checkmark on verified save.
 */
export const SavedIndicator: React.FC<SavedIndicatorProps> = ({ state, label, className }) => {
  if (state === 'idle') return null;
  return (
    <span
      role="status"
      aria-live="polite"
      className={`cw-saved-indicator cw-saved-indicator--${state}${className ? ` ${className}` : ''}`}
      data-save-state={state}
    >
      {state === 'saved' ? (
        <span className="cw-saved-check" aria-hidden="true">
          <CheckIcon size={12} />
        </span>
      ) : null}
      {state === 'saving' ? <span className="cw-sync-dot" aria-hidden="true" /> : null}
      <span>{label ?? (state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Save failed')}</span>
    </span>
  );
};
