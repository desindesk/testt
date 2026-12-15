import type { RefCallback } from 'react';

const EDGE = 8;
const GAP = 4;

/**
 * Keeps an open menu or picker attached to its parent element and inside the visible viewport.
 * Fixed positioning escapes scrolling tables; the panel flips above when there is more room there.
 * Listeners and the observer exist only while the panel is mounted.
 */
function attach(panel: HTMLElement, align: 'start' | 'end') {
  const anchor = panel.parentElement;
  if (!anchor) return;
  const ownMaxHeight = Number.parseFloat(getComputedStyle(panel).maxHeight) || Infinity;
  const place = () => {
    const view = window.visualViewport;
    const viewLeft = view?.offsetLeft ?? 0;
    const viewTop = view?.offsetTop ?? 0;
    const viewRight = viewLeft + (view?.width ?? window.innerWidth);
    const viewBottom = viewTop + (view?.height ?? window.innerHeight);
    const at = anchor.getBoundingClientRect();
    const below = viewBottom - at.bottom - GAP - EDGE;
    const above = at.top - viewTop - GAP - EDGE;
    const natural = Math.min(panel.scrollHeight + panel.offsetHeight - panel.clientHeight, ownMaxHeight);
    const openAbove = natural > below && above > below;
    panel.style.maxHeight = `${Math.max(96, Math.min(ownMaxHeight, openAbove ? above : below))}px`;

    const { width, height } = panel.getBoundingClientRect();
    const left = Math.max(viewLeft + EDGE, Math.min(align === 'end' ? at.right - width : at.left, viewRight - width - EDGE));
    const wantedTop = openAbove ? at.top - GAP - height : at.bottom + GAP;
    const top = Math.max(viewTop + EDGE, Math.min(wantedTop, viewBottom - height - EDGE));
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    // A transformed ancestor becomes the containing block; correct for its offset.
    const placed = panel.getBoundingClientRect();
    if (Math.abs(placed.left - left) > 1) panel.style.left = `${2 * left - placed.left}px`;
    if (Math.abs(placed.top - top) > 1) panel.style.top = `${2 * top - placed.top}px`;
  };
  Object.assign(panel.style, {
    position: 'fixed', right: 'auto', bottom: 'auto', margin: '0', overflowY: 'auto',
    boxSizing: 'border-box', maxWidth: `min(${getComputedStyle(panel).maxWidth === 'none' ? '100vw' : getComputedStyle(panel).maxWidth}, calc(100vw - ${2 * EDGE}px))`,
    zIndex: 'var(--cw-z-popover)'
  });
  place();
  const onScroll = (event: Event) => {
    if (!(event.target instanceof Node) || !panel.contains(event.target)) place();
  };
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
  observer?.observe(panel);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', onScroll, true);
  window.visualViewport?.addEventListener('resize', place);
  return () => {
    observer?.disconnect();
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', onScroll, true);
    window.visualViewport?.removeEventListener('resize', place);
  };
}

/** Use as `ref` on a panel rendered directly inside its trigger's wrapper. */
export const anchorPanelStart: RefCallback<HTMLElement> = (panel) => (panel ? attach(panel, 'start') : undefined);
export const anchorPanelEnd: RefCallback<HTMLElement> = (panel) => (panel ? attach(panel, 'end') : undefined);
