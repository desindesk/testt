# 30 — Design System Inventory

- **Authoritative System:** Official **Ant Design 6.7.4** (`antd@6.7.4`, exact pinned in `package.json` & `packages/ui/package.json`) + `@ant-design/icons@6.3.4`.
- **Canonical Provider:** `packages/ui/src/design-system/DesignSystemProvider.tsx` (`ConfigProvider` + `App`) + `antdTokenBridge.ts`.
- **Light-Mode Color Foundation (`packages/ui/src/design-system/colorFoundation.ts`):**
  - **78% Neutral:** White `#FFFFFF`, Daylight `#FAFAFC`, Section Hover `#F7F8FA`, Disabled Fill `#F0F1F4`, Divider `#E5E7EC`, Separation `#D5D8DF`, Disabled Text `#A2A9B8`, Control Border `#858D9B`.
  - **8% Carbon:** Base `#182137` (primary action buttons with `primaryShadow: 'none'`), Strong Secondary `#424956`, Secondary Text `#646B78`, Deep `#101827`.
  - **14% Semantic Spectrum:** Violet `#A184E3` (Collaboration), Indigo `#7971E4` (AI/Innovation), Blue `#4385DE` (Brand/Primary Selection), Green `#39A982` (Success), Yellow `#FFD66E` (Advisory), Orange `#EF965A` (Warning), Red `#D95567` (Error/Destructive).
- **Dark Mode:** Official Ant Design `theme.darkAlgorithm`.
- **Active Violation Found (`GAP-001`):** `packages/ui/src/tokens/tokens.css` contains a hardcoded `background: rgba(0, 0, 0, 0.1);` inside `.cw-layout08-backdrop`, causing `tests/unit/design-system.test.tsx:226` to **FAIL**!
