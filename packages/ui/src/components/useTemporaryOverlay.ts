import { useLayoutEffect, useRef } from 'react';

type DismissReason = 'outside' | 'escape';
interface TemporaryOverlay {
  contains: (path: EventTarget[]) => boolean;
  dismiss: (reason: DismissReason) => void;
}

const openOverlays: TemporaryOverlay[] = [];

function outsideOverlays(event: Event): TemporaryOverlay[] {
  const path = event.composedPath();
  // The list or calendar of a field is drawn at the end of the page, but it belongs to the field that opened it.
  if (path.some((target) => target instanceof Element && target.matches('.ant-select-dropdown, .ant-picker-dropdown'))) return [];
  const outside: TemporaryOverlay[] = [];
  for (const overlay of [...openOverlays].reverse()) {
    if (overlay.contains(path)) break;
    outside.push(overlay);
  }
  return outside;
}

function isDestructiveTarget(event: Event): boolean {
  return event.composedPath().some((target) =>
    target instanceof Element && target.matches('.ant-btn-dangerous, .ant-menu-item-danger, .ant-dropdown-menu-item-danger, [data-destructive="true"]')
  );
}

function onPointerDown(event: PointerEvent) {
  if (isDestructiveTarget(event)) return;
  for (const overlay of outsideOverlays(event)) overlay.dismiss('outside');
}

function onClick(event: MouseEvent) {
  if (!isDestructiveTarget(event)) return;
  const outside = outsideOverlays(event);
  if (outside.length === 0) return;
  // The first outside click only dismisses the overlay when it lands on a destructive action.
  event.preventDefault();
  event.stopPropagation();
  for (const overlay of outside) overlay.dismiss('outside');
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
  const overlay = openOverlays.at(-1);
  if (!overlay) return;
  // An open Ant Design list or calendar closes first.
  if (document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')) return;
  const path = event.composedPath();
  // A field that cancels its own edit, or a list that is open in it, uses Escape first.
  if (path.some((target) => target instanceof HTMLElement && target.dataset.escape === 'self')) return;
  if (!overlay.contains(path) && path.some((target) =>
    target instanceof Element && target.matches('[aria-modal="true"], [role="alertdialog"], [role="menu"]')
  )) return;
  event.preventDefault();
  event.stopPropagation();
  overlay.dismiss('escape');
}

export function useTemporaryOverlay(open: boolean, options: TemporaryOverlay) {
  const current = useRef(options);
  useLayoutEffect(() => { current.current = options; }, [options]);
  useLayoutEffect(() => {
    if (!open) return;
    const overlay: TemporaryOverlay = {
      contains: (path) => current.current.contains(path),
      dismiss: (reason) => current.current.dismiss(reason)
    };
    if (openOverlays.length === 0) {
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('click', onClick, true);
      document.addEventListener('keydown', onKeyDown, true);
    }
    openOverlays.push(overlay);
    return () => {
      const index = openOverlays.indexOf(overlay);
      if (index !== -1) openOverlays.splice(index, 1);
      if (openOverlays.length === 0) {
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('keydown', onKeyDown, true);
      }
    };
  }, [open]);
}

/** Closes a menu on an outside press or Escape. Put the returned ref on the element that holds the trigger and the panel. */
export function useMenuDismissal(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useTemporaryOverlay(open, {
    contains: (path) => ref.current !== null && path.includes(ref.current),
    dismiss: (reason) => {
      if (reason === 'escape') ref.current?.querySelector('button')?.focus();
      close();
    }
  });
  return ref;
}
