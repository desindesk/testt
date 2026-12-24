# Permanent Design System & Color Foundation Rule (Ant Design 6.7.4)

Creative Work OS uses **official Ant Design 6.7.4** (`antd@6.7.4`, exact pinned version) with `@ant-design/icons@6.3.4` and the **approved Color Foundation** (`packages/ui/src/design-system/colorFoundation.ts`) as its **sole, permanent UI and color foundation**.

## Mandatory Rules for Every Edit or Update

1. **Ant Design 6.7.4 First**: Every new or edited component, layout, form, table, date/time picker, modal, drawer, dropdown, avatar, badge, tooltip, or icon MUST use genuine official Ant Design 6.7.4 components and `@ant-design/icons` (`packages/ui/src/components/Icons.tsx`).
2. **Approved Light-Mode Color Foundation (`colorFoundation.ts`)**:
   - **78% Neutral**: White `#FFFFFF`, Daylight `#FAFAFC`, Section/Hover `#F7F8FA`, Disabled `#F0F1F4`, Divider `#E5E7EC`, Separation `#D5D8DF`, Disabled Text `#A2A9B8`, Control Border `#858D9B`.
   - **8% Carbon**: `#182137` (primary text & standard primary action buttons), `#424956` (hover & strong secondary), `#646B78` (secondary text), `#101827` (pressed), `#FFFFFF` foreground, `primaryShadow: 'none'` (no blue bottom shadow on Carbon buttons).
   - **14% Semantic Spectrum**:
     - **Violet** (`#F3EDFF / #E7D5FF / #C8A9F4 / #A184E3 / #7650A8 / #4D307D`) — Human Collaboration & Avatars
     - **Indigo** (`#F3F2FC / #DCD8FF / #ABA5F5 / #7971E4 / #5046C8 / #302A80`) — Innovation & AI
     - **Blue** (`#EDF5FF / #CCE4FF / #8ABEFF / #4385DE / #2458AE / #193B75`) — Brand, Information, Selection & Focus (`colorPrimary: '#4385DE'`)
     - **Green** (`#EDF8F2 / #BCEBD5 / #76D5AC / #39A982 / #226C53 / #164D3D`) — Success & Completion
     - **Yellow** (`#FFF5D9 / #FFF0B5 / #FFE48A / #FFD66E / #795300 / #543900`) — Advisory & Notice
     - **Orange** (`#FFF1E7 / #FFDEC0 / #FFB477 / #EF965A / #9B4C19 / #713216`) — Warning & Review
     - **Red** (`#FDECF0 / #FFC9D0 / #F77B89 / #D95567 / #A92E43 / #651D30`) — Error & Destructive
3. **Dark Mode**: Preserve official Ant Design `theme.darkAlgorithm` for Dark mode; retain only Light, Dark, and System appearance switching.
4. **Centralised Tokens Only**: Never add raw `#hex` or `rgba()` colour literals to `packages/ui/src/tokens/tokens.css` or individual pages. Consume centralised Ant Design tokens and `--cw-*` variables bridged by `antdTokenBridge.ts`.
5. **No Competing Libraries**: Never introduce shadcn/ui, Radix UI, Tailwind CSS, MUI, Lucide, Equilibrium, or design-system switchers.
6. **Mandatory Conflict Notification**: If any user request, component update, layout change, or third-party dependency conflicts with Ant Design 6.7.4 or this Color Foundation, **explicitly notify the user of the conflict** and wait for confirmation before deviating.
7. **Verification**: Run `npx.cmd vitest run tests/unit/design-system.test.tsx` after any UI, theme, or dependency change.
