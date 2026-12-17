# Light Spectrum — Equilibrium Enhanced v1.0

**Status:** Official Approved Production Baseline (Locked)  
**Visual Treatment:** Formal Luminous  
**Default Variant:** `equilibrium-enhanced` (`OFFICIAL_DESIGN_SYSTEM_VARIANT`)  
**Single Source of Truth:** `packages/ui/src/design-system/tokens.ts` · `packages/ui/src/design-system/theme.ts`  
**Live Interactive Reference:** `/design-foundation`

> **Governance Lock Rule:** All existing and future pages, features, and UI components must inherit and comply with this design system universally. Do not introduce new colours, hardcode UI HEX values in components, alter frozen tokens, or deviate from the established Formal Luminous visual language without explicit approval.

---

## 1. Design Philosophy & Visual Balance

**VIBGYOR is our identity. White is our canvas. Context determines the colour.**  
**Equal importance. Contextual expression. Universal consistency.**

All seven visible spectrum families (Violet, Indigo, Blue, Green, Yellow, Orange, Red) carry equal conceptual importance without preferential dominance by Indigo or any single hue. Carbon (`#182137`) handles structure, typography, and standard primary actions.

Approximate visual distribution guideline (flexible design guidance, not rigid pixel quotas):
- **White & Neutral Surfaces:** ~78%
- **Carbon Typography & Structure:** ~8%
- **Contextual VIBGYOR Expression:** ~14%

---

## 2. Frozen Three-Layer Token Architecture

**Foundation Tokens → Semantic Tokens → Component Tokens**

All three layers are runtime-frozen (`Object.freeze`) in `packages/ui/src/design-system/tokens.ts`, wired into Ant Design 6.7.2 via `buildAntTheme` (`packages/ui/src/design-system/theme.ts`), and propagated as CSS custom properties onto the root `<AntApp>` container via `buildEquilibriumEnhancedCssVars()`.

### 2.1 VIBGYOR 6-Level Tonal Scales (`EQUILIBRIUM_ENHANCED_FOUNDATION.spectrum`)

| Family | Contextual Role | Luminous Tint (`tint`) | Light (`light`) | Soft (`soft`) | Spectrum (`expressive`) | Functional (`functional`) | Deep (`deep`) |
|---|---|---|---|---|---|---|---|
| **Violet** | AI, intelligence & automation | `#F3EDFF` | `#E7D5FF` | `#C8A9F4` | `#A184E3` | `#7650A8` | `#4D307D` |
| **Indigo** | Selection & focus | `#F3F2FC` | `#DCD8FF` | `#ABA5F5` | `#7971E4` | `#5046C8` | `#302A80` |
| **Blue** | Information, communication & links | `#EDF5FF` | `#CCE4FF` | `#8ABEFF` | `#4385DE` | `#2458AE` | `#193B75` |
| **Green** | Success, approval & completion | `#EDF8F2` | `#BCEBD5` | `#76D5AC` | `#39A982` | `#226C53` | `#164D3D` |
| **Yellow** | Advisory notices | `#FFF5D9` | `#FFF0B5` | `#FFE48A` | `#FFD66E` | `#795300` | `#543900` |
| **Orange** | Warning, attention & review | `#FFF1E7` | `#FFDEC0` | `#FFB477` | `#EF965A` | `#9B4C19` | `#713216` |
| **Red** | Errors & destructive actions | `#FDECF0` | `#FFC9D0` | `#F77B89` | `#D95567` | `#A92E43` | `#651D30` |

### 2.2 White Light & Neutral Structure (`EQUILIBRIUM_ENHANCED_FOUNDATION.neutral`)

| Token | Value | Usage |
|---|---|---|
| `white` | `#FFFFFF` | Page canvas, containers, elevated surfaces |
| `daylight` | `#FAFAFC` | Secondary surfaces, table headers, empty-state framing |
| `sectionHover` | `#F7F8FA` | Section fills & neutral hover surfaces |
| `disabledFill` | `#F0F1F4` | Disabled control backgrounds & Carbon action tint |
| `divider` | `#E5E7EC` | Hairline borders & structural dividers |
| `separation` | `#D5D8DF` | Secondary separation & unset chart segments |
| `disabledText` | `#A2A9B8` | Disabled labels & icons |
| `controlBorder` | `#858D9B` | Functional borders on inputs & secondary buttons |
| `secondaryText` | `#646B78` | Secondary / muted copy & placeholders |
| `strongSecondary` | `#424956` | Strong secondary text, table headers, Carbon hover |
| `carbon` | `#182137` | Primary text, headings, brand mark, avatars, primary CTAs |

### 2.3 Universal Interaction States (`EQUILIBRIUM_ENHANCED_FOUNDATION.interaction`)

| Token | Value | Role |
|---|---|---|
| `primaryAction` | `#182137` | Standard primary buttons (Carbon) |
| `actionHover` | `#424956` | Primary button hover |
| `actionPressed` | `#101827` | Primary button active / pressed |
| `actionTint` | `#F0F1F4` | Neutral user bubbles, subtle pill counts |
| `selection` | `#5046C8` | Active navigation, checked controls, tabs ink-bar |
| `selectedFill` | `#F3F2FC` | Selected rows, sidebar items, segmented active pills |
| `selectionHover` | `#ECEAFB` | Hover state on selected items |
| `focusRing` | `#5046C8` | Universal `:focus-visible` indicator (`2px solid #5046C8`) |

### 2.4 Spectral Edge & Product Branding

- **Spectral Edge:** retired. Do not use the gradient, its glow or its animation on any control.
- **Home attribution:** Static bottom-centred `"A product by desindesk"` with 1px spectral underline beneath the lowercase Carbon wordmark.
- **Optional Home Module Shortcuts (separate from semantic status colours):** `My Work` (Indigo), `Projects` (Blue), `Library` (Green), `People` (Yellow), `Contacts` (Orange), `Settings` (Neutral). Never assign arbitrary category colours to project sections or screens.

---

## 3. Universal Component Rules

1. **Buttons & Action Hierarchy:** Standard primary buttons are always Carbon (`#182137`), secondary buttons are white with `#858D9B` border, links are Blue (`#2458AE`), destructive actions are Red (`#A92E43` solid or `#FDECF0`/`#FFC9D0`/`#A92E43` outlined), and disabled buttons are `#F0F1F4` with `#A2A9B8` text.
2. **Selection & Navigation:** Active sidebar items, tree nodes, tabs, segmented pills, checkboxes, radios, and switches use Indigo (`#5046C8` / `#F3F2FC` / `#DCD8FF`). Active sidebar rows use fill and text colour only, with no vertical line.
3. **Banners, Alerts & Notices:** All alerts use luminous tint backgrounds and a uniform light border, with the meaning carried by icon, tint and text and no coloured edge — **Yellow** for advisory notices/banners (including browser storage advisories), **Blue** for information, **Green** for success, **Orange** for warning/attention, and **Red** for errors.
4. **AI & Automation:** AI composers, bot badges, stage labels, answer cards, follow-up chips, and recurring schedule indicators (`↻`) use **Violet** (`#F3EDFF` / `#E7D5FF` / `#A184E3` / `#7650A8`).
5. **Formal Luminous Containers:** Dashboard cards, Overview pillars, Governance/Settings/Profile panels, and Empty states use pure white (`#FFFFFF`) or Daylight (`#FAFAFC`) framed surfaces with `1px solid #E5E7EC` dividers and restrained `2px` contextual top edges where appropriate.
6. **Accessibility (WCAG 2.2 AA):**
   - Maintain ≥ `4.5:1` contrast on all body/functional text (all 7 functional hues against `#FFFFFF` and their respective luminous tints exceed `5.2:1`; Carbon on White is `16.01:1`).
   - Never use colour as the sole indicator of meaning — always pair semantic tints with explicit labels, icons, or Micro Dots.
   - Respect `prefers-reduced-motion` and forced-colors focus indicators.

---

## 4. Production Lock & Archived Development References

- **Production Builds (`import.meta.env.DEV === false`):**
  - `DesignSystemProvider` defaults to `OFFICIAL_DESIGN_SYSTEM_VARIANT` (`'equilibrium-enhanced'`) with `allowDevOverrides={false}`, ignoring URL `?theme=` parameters and `localStorage` overrides.
  - `DevThemeSwitcher` and the Design Foundation theme comparison bar are strictly gated to `import.meta.env.DEV` and are never rendered in production.
- **Archived Development References (`ARCHIVED_REFERENCE_VARIANTS`):**
  - `minimal`, `balanced`, and `equilibrium` are preserved intact inside `@cwos/ui` strictly as archived development comparison references. They must not be used as production defaults or extended with new production-only features.
- **Verification Gate:** Any change touching `packages/ui/src/design-system/*` or theme styles must pass the frozen token lock suite in `apps/web/test/design-system.test.tsx`, `npm run typecheck`, `vitest run --project web`, `npm run build -w @cwos/web`, and Playwright accessibility/layout-geometry checks.

## Shared interaction controls

Use the shared context menu, temporary overlay and shortcut components with the official UI package. Preserve semantic tokens, keyboard focus, touch alternatives and the current appearance preference. Keep safe outside dismissal distinct from form and destructive confirmation dismissal.

## Contextual controls

The Profile menu keeps the username neutral and uses the approved full pill treatment on hover and while open. Inline Theme controls use shared Ant Design icons and the existing appearance preference. Stage configuration uses an anchored editor and preserves the selected file Stage. AI & Search suggestions remain local to the composer and respect reduced motion, focus and processing state.
