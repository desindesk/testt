# Creative Work OS — Permanent Design System Governance Rules

**Authoritative Design System:** Official **Ant Design 6.7.4** (`antd@6.7.4`, exact pinned version) with official `@ant-design/icons`.

These rules apply permanently to every future developer, coding agent, feature, screen, dialog, drawer, overlay, and product update across Web, Desktop (Electron), and Mobile runtimes.

## Mandatory Rules

0. **Color Foundation & Conflict Notification:** All Light-mode colours MUST follow the approved Color Foundation in `packages/ui/src/design-system/colorFoundation.ts` (78% Neutral, 8% Carbon `#182137` primary actions with `primaryShadow: 'none'`, 14% Semantic Spectrum: Violet `#A184E3` collaboration, Indigo `#7971E4` AI, Blue `#4385DE` brand/selection, Green `#39A982` success, Yellow `#FFD66E` advisory, Orange `#EF965A` warning, Red `#D95567` error). Dark mode uses official `theme.darkAlgorithm`. **If any requested edit, component, layout, or styling conflicts with Ant Design 6.7.4 or this Color Foundation, notify the user immediately before proceeding.**
1. **Single Approved Design System:** Ant Design is the only approved active design system in Creative Work OS.
2. **Exact Version Baseline:** The approved baseline is exactly `antd@6.7.4` (no caret `^` or tilde `~` floating ranges).
3. **Official Layout & Component Patterns:** All new pages must follow official Ant Design layout and component patterns (`ConfigProvider`, `App`, `Layout`, `Menu`, `Table`, `Form`, `Modal`, `Drawer`, `FloatButton`, `Descriptions`, `Tag`, `Progress`, `Alert`, `Empty`, `Spin`, `Skeleton`).
4. **Official Interactive Controls:** All new interactive controls must use appropriate official Ant Design components rather than handcrafted visual duplicates.
5. **Official Icon Library:** All new icons must use `@ant-design/icons` (standardised in `packages/ui/src/components/Icons.tsx`). Preserve genuine organisation logos, provider logos, and necessary native file-type artwork. Use `SendOutlined` for AI, Search, and Chat send actions.
6. **Centralised Design Tokens:** All custom styling must consume centralised Ant Design tokens bridged via `DesignSystemProvider` and `antdTokenBridge.ts` (`--cw-*` / `--cwos-ant-*` / `theme.useToken()`).
7. **No Competing Design Systems:** No independent design systems (including shadcn/ui, Radix UI, MUI, Chakra, Tailwind CSS) may be introduced.
8. **No Arbitrary Theme Variants:** No design-system switching controls, variant selectors, or experimental theme variants may be introduced.
9. **No Obsolete Components Restored:** Equilibrium, Equilibrium Enhanced, Balanced, Minimal, Liquid Clarity, Formal Luminous, and shadcn/ui variants must never be restored.
10. **No Hardcoded Application-Wide Colour Systems:** Do not hardcode `#hex` or `rgba()` colour literals in `packages/ui/src/tokens/tokens.css` or shared UI primitives.
11. **Appearance Modes:** Every new feature must support **Light**, **Dark**, and **System** appearance via Ant Design's official `theme.defaultAlgorithm` and `theme.darkAlgorithm`.
12. **Responsive Layouts:** Every new feature must support responsive Desktop, Laptop, Tablet, and Mobile layouts using official breakpoints and responsive components (`Drawer`, `Table` scroll, wrapping toolbars).
13. **Accessibility:** Every new feature must preserve WCAG 2.2 AA contrast, visible keyboard focus, screen-reader labels, Escape dismissal, and `prefers-reduced-motion` compliance.
14. **Complete UI States:** Every new feature must implement truthful loading, empty, error, disabled, offline, and permission-restricted states.
15. **Security & Permissions:** Every new feature must enforce effective permissions at UI, API, Electron IPC, and native filesystem boundaries.
16. **Documented Exceptions:** Narrowly scoped exceptions (e.g., native OS file pickers, drag-and-drop surfaces, specialised canvas visualisations) require documented justification and explicit product-owner approval.
17. **Verified v6.7.4 APIs:** Installed Ant Design 6.7.4 APIs must be verified before use; do not rely on deprecated v4/v5 props.
18. **Controlled Version Upgrades:** Future Ant Design version upgrades require full regression testing and explicit product-owner approval.

## Automated Enforcement
Compliance is automatically enforced in `tests/unit/design-system.test.tsx`, which verifies exact `antd@6.7.4` pinning, absence of competing UI/icon libraries, zero hardcoded colour literals in `tokens.css`, and genuine Ant Design component rendering.
