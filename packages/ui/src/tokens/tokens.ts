import type { AppearanceMode } from '../design-system/appearance.js';

export type { AppearanceMode };

let lastPointer: { x: number; y: number } | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      lastPointer = { x: e.clientX, y: e.clientY };
    },
    { capture: true, passive: true }
  );
}

/**
 * Marks the chosen appearance on the document with the official Ant Design
 * circular View Transition reveal expanding from the clicked toggle.
 * Falls back to an immediate switch when reduced motion is enabled or unsupported.
 */
export function applyAppearanceTheme(mode: AppearanceMode, rootElement?: HTMLElement): void {
  if (typeof document === 'undefined') return;
  const target = rootElement ?? document.documentElement;
  const prev = target.getAttribute('data-theme');
  if (prev === mode) return;

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> };
  };
  const reducedMotion =
    target.dataset.reducedMotion === 'true' ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  if (rootElement || !doc.startViewTransition || reducedMotion || prev === null) {
    target.setAttribute('data-theme', mode);
    return;
  }

  const x = lastPointer?.x ?? window.innerWidth / 2;
  const y = lastPointer?.y ?? window.innerHeight / 2;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const transition = doc.startViewTransition(() => {
    target.setAttribute('data-theme', mode);
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: 400,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {
      /* ignore aborted transitions */
    });
}
