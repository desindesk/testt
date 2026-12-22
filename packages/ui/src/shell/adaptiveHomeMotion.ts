/**
 * Centralised motion configuration and lightweight FLIP shared-element helper
 * for Creative Work OS — Adaptive Home Option 03 (420ms Hybrid Fluid).
 */

export type HomeLayoutOption = 'current' | 'split_launcher' | 'adaptive_home';

export type AdaptiveHomePhase = 'resting' | 'composing' | 'opening' | 'active' | 'closing';

export type AICompanionMode = 'hidden' | 'docked' | 'expanded' | 'minimized' | 'closed';

export const AI_COMPANION_MOTION = {
  homeToCompanionMs: 320,
  destinationAppearMs: 200,
  minimizeToPillMs: 240,
  closeToIconMs: 240,
  reopenFromFloatingMs: 280,
  expandRestoreMs: 250,
  returnToHomeMs: 420,
  hoverMs: 150,
  pressMs: 120,
  messageRevealMs: 220,
  primaryEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  entranceEasing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'
} as const;

export const ADAPTIVE_HOME_MOTION = {
  openingMs: 420,
  closingMs: 420,
  navMs: 420,
  composerMs: 420,
  navLabelMs: 380,
  brandingFadeMs: 180,
  conversationRevealMs: 220,
  dividerMs: 200,
  navHoverMs: 150,
  composerFocusMs: 150,
  sendPressMs: 120,
  searchCardHoverMs: 150,
  themeTransitionMs: 200,
  primaryEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  entranceEasing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface FlipRectSnapshot {
  navItems: Map<string, DOMRect>;
  composer: DOMRect | null;
}

export function captureFlipSnapshot(root: HTMLElement | null): FlipRectSnapshot {
  const navItems = new Map<string, DOMRect>();
  if (!root) return { navItems, composer: null };

  const navNodes = root.querySelectorAll<HTMLElement>('[data-flip-nav-id]');
  navNodes.forEach((node) => {
    const id = node.dataset.flipNavId;
    if (id) navItems.set(id, node.getBoundingClientRect());
  });

  const composerNode = root.querySelector<HTMLElement>('[data-flip-composer="true"]');
  const composer = composerNode ? composerNode.getBoundingClientRect() : null;

  return { navItems, composer };
}

/**
 * Runs a compositor-friendly FLIP animation from the captured snapshot to the
 * current settled layout. Cancels any previous animations on the same elements
 * and guarantees no residual transforms remain.
 */
export function runAdaptiveHomeFlip(
  root: HTMLElement | null,
  before: FlipRectSnapshot,
  durationMs: number,
  activeAnimations: Animation[]
): void {
  // Cancel any in-flight animations to support seamless interruption
  while (activeAnimations.length > 0) {
    const anim = activeAnimations.pop();
    try {
      anim?.cancel();
    } catch {
      // Ignore already finished/cancelled animations
    }
  }

  if (!root || prefersReducedMotion() || typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') {
    return;
  }

  const easing = ADAPTIVE_HOME_MOTION.primaryEasing;

  // 1. Coordinated navigation icon + label movement (no cascade, no rotation/squash)
  const navNodes = root.querySelectorAll<HTMLElement>('[data-flip-nav-id]');
  navNodes.forEach((node) => {
    const id = node.dataset.flipNavId;
    if (!id) return;
    const prev = before.navItems.get(id);
    if (!prev) return;
    const next = node.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;

    const anim = node.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' }
      ],
      {
        duration: durationMs,
        easing,
        fill: 'none'
      }
    );
    activeAnimations.push(anim);
  });

  // 2. Composer shared-element movement (translate only to avoid distorting text, caret or icons)
  const composerNode = root.querySelector<HTMLElement>('[data-flip-composer="true"]');
  if (composerNode && before.composer) {
    const next = composerNode.getBoundingClientRect();
    const dx = before.composer.left + before.composer.width / 2 - (next.left + next.width / 2);
    const dy = before.composer.top - next.top;
    if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
      const anim = composerNode.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)` },
          { transform: 'translate3d(0, 0, 0)' }
        ],
        {
          duration: durationMs,
          easing,
          fill: 'none'
        }
      );
      activeAnimations.push(anim);
    }
  }
}
