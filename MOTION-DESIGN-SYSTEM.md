# Creative Work OS — Permanent Universal Motion & Effects System

> **Permanent Governance Rule:**
> All existing and future CWOS modules, pages, components, dialogs, menus, actions, and interactive features must follow the centralized CWOS Motion & Effects System. Reuse approved motion tokens, presets, shared components, and accessibility preferences. Do not introduce isolated, inconsistent, or hardcoded animation implementations without a documented technical justification.

## 1. Architecture & Single Source of Truth

The CWOS Motion & Effects System is built directly on top of **Ant Design 6.7.4** and lightweight GPU-friendly CSS transitions/keyframes, with zero redundant animation engines:

| Module | Path | Responsibility |
|---|---|---|
| Semantic & Action Tokens | `packages/ui/src/motion/motionTokens.ts` | 9-tier `MOTION_SCALE`, action `MOTION_DURATIONS`, `MOTION_EASINGS`, Ant Design `buildAntdMotionTokens()`, CSS bridge `buildMotionCssVariables()`. |
| User Preferences & Accessibility | `packages/ui/src/motion/motionPreferences.ts` | Persistent modes (`system` / `standard` / `enhanced` / `reduced` / `off`), speed multipliers (`0.8×` / `1.0×` / `1.25×`), category toggles, OS `prefers-reduced-motion` integration, `useMotionPreference()`. |
| Motion Primitives | `packages/ui/src/motion/motionPrimitives.tsx` | `PageTransition`, `CollapseTransition`, `MotionItem`, `SavedIndicator`, `useRecordMotion`, `useReducedMotion`. |
| Design System Bridge | `packages/ui/src/design-system/DesignSystemProvider.tsx` | Synchronizes `ConfigProvider` motion tokens and `:root` `--cw-motion-*` CSS variables live. |
| Personal Settings UI | `packages/ui/src/components/AppearanceSwitcher.tsx` | `MotionPreferenceToggle` inside Personal Appearance Settings. |
| CSS Keyframes & Micro-interactions | `packages/ui/src/tokens/tokens.css` | Action keyframes (`cw-motion-create`, `cw-motion-archive`, `cw-motion-delete`, `cw-motion-restore`, etc.), reduced-motion rules, zero hardcoded colour literals. |

## 2. Universal Motion Tokens

### 9-Tier Semantic Duration Scale (`MOTION_SCALE`)

| Token | CSS Variable | Base Duration | Purpose |
|---|---|---:|---|
| `instant` | `--cw-motion-instant` | `0ms` | Disabled motion / immediate state change |
| `micro` | `--cw-motion-micro` | `80ms` | Immediate tactile interaction feedback |
| `fast` | `--cw-motion-fast` | `100–140ms` | Hover, press, selection |
| `quick` | `--cw-motion-quick` | `150ms` | Menus, tooltips, inline changes |
| `standard` | `--cw-motion-standard` | `200ms` | Creation, removal, expansion |
| `spatial` | `--cw-motion-spatial` | `250ms` | Reordering, movement, restoration |
| `slow` | `--cw-motion-slow` | `300ms` | Drawers and complex layout changes |
| `extended` | `--cw-motion-extended` | `400ms` | Selected larger transitions |
| `highlight` | `--cw-motion-highlight` | `750ms` | Temporary visual emphasis for new/restored items |

### Easing Curves (`MOTION_EASINGS`)

| Curve | CSS Variable | Value | Usage |
|---|---|---|---|
| `standard` | `--cw-ease-standard` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Hover, tabs, layout transitions |
| `decelerate` | `--cw-ease-decelerate` | `cubic-bezier(0.16, 1, 0.3, 1)` | Entering elements (modals, pages, new items) |
| `accelerate` | `--cw-ease-accelerate` | `cubic-bezier(0.4, 0, 1, 1)` | Exiting elements (delete, archive, close) |
| `emphasized` | `--cw-ease-emphasized` | `cubic-bezier(0.22, 1, 0.36, 1)` | Deliberate spatial movement (sidebar, drawers, reorder) |
| `settle` | `--cw-ease-settle` | `cubic-bezier(0.34, 1.35, 0.64, 1)` | Controlled checkmark/pin settle (non-bouncy) |
| `linear` | `--cw-ease-linear` | `linear` | Continuous progress indicators |

## 3. Action-Specific Motion Catalogue

- **Creation / Addition (`cw-motion-create`, `cw-motion-add`, `cw-motion-duplicate`):** Subtle fade, expansion, and temporary highlight (`200–250ms`). Never forces items out of their active sort/group position.
- **Archive (`cw-motion-archive`):** Neutral directional slide-out and collapse (`260ms`). Never uses destructive red styling; offers Undo where reversible.
- **Removal vs. Permanent Deletion (`cw-motion-delete`):** Confirmed fade-out and collapse (`210ms`) only after server confirmation. Never uses explosions, dramatic shrinking, or misleading Undo on irreversible storage deletion.
- **Restoration (`cw-motion-restore`):** Smooth reverse reveal with temporary highlight (`290ms`).
- **Task Completion & Save (`cw-motion-complete`, `SavedIndicator`):** Verified checkmark reveal and brief semantic success tint (`280ms`). Never shown before backend persistence succeeds.
- **Error (`cw-motion-error`):** Restrained semantic error feedback without shaking entire forms.

## 4. User Preferences & Accessibility

Users configure motion under **Profile & Settings → Appearance → Motion & Effects**:

- **Modes:** `Follow System`, `Standard` (default), `Enhanced`, `Reduced`, `Off`.
- **Speed:** `Fast (0.8×)`, `Normal (1.0×)`, `Relaxed (1.25×)`.
- **Category Controls:** Page & layout transitions, Creation & removal effects, Hover & press effects, Notification effects, Board & canvas effects, Decorative loading effects.
- **OS Accessibility:** Active `prefers-reduced-motion: reduce` is automatically honoured by `Follow System` and `Standard` modes unless the user explicitly selects `Enhanced`.
- **Persistence:** Saved immediately in `localStorage` (`cwos:motion-preferences:v1`) and synchronized live to `<html>` data attributes, CSS custom properties, and Ant Design `ConfigProvider`.

## 5. Performance & Prohibited Patterns

- **Approved:** `transform` and `opacity` animations, CSS `grid-template-rows` collapse (`CollapseTransition`), virtualized list compatibility, truthful backend-driven states.
- **Prohibited:** Persistent `will-change` on containers holding fixed modals/menus, hardcoded animation durations, confetti/explosions/neon glows, fake loading percentages, replaying entrance animations on background refreshes, or blocking backend mutations on animation completion.
