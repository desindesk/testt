# CWOS Next-Gen Boards — Verification & Evidence Report

## 1. Governance Note
- Per `AGENTS.md` (Permanent Governance), **Official Ant Design 6.7.4** (`antd@6.7.4`), `@ant-design/icons`, and the approved Color Foundation (`packages/ui/src/design-system/colorFoundation.ts`) remain the sole design system; Equilibrium was not reintroduced.

## 2. Bugs Reproduced & Fixed
1. **Card Selection Blocked on Material/Furniture Text Area** — Reproduced live during Playwright E2E: `onPointerDown={(e) => e.stopPropagation()}` on the inner card wrapper blocked card selection and prevented the Contextual Inspector from opening.
   - **Fix:** Removed wrapper `stopPropagation` in `VisualBoardCardRenderer.tsx` and updated `VisualBoardStudio.tsx` `onPointerDown` so clicking anywhere on a card always selects it while suppressing drag initiation on interactive form controls (`input, textarea, button, select, a, [contenteditable="true"]`).
2. **Dense Graph-Paper Canvas & Left Toolbar Scrollbar** — Fixed via `0041_board_plain_default_background.sql`, subtle optional Grid/Dots, and `width: 88px; overflow-x: hidden;` on `.cw-board-tools`.
3. **Permanent Checklist Row Clutter** — Replaced permanent `Make Task` / `×` buttons with hover/focus-within `.cw-checklist-row-actions`.

## 3. Feature Matrix & Evidence

| Capability | Platform | Status | Evidence |
|---|---|---|---|
| Board Library & Studio Templates (Moodboard, Materials & Finishes, Concept Options, Design Review, Client Presentation) | Web | **PASS** | `screenshots/01-boards-library-web.png`, `screenshots/02-board-canvas-materials-template-web.png` |
| Contextual Inspector (`Edit` / `Details` / `Related`) — Material & Furniture Cards | Web | **PASS** | `screenshots/03-material-inspector-edit-web.png`, `screenshots/04-material-inspector-details-web.png`, `screenshots/05-material-inspector-related-web.png` |
| Contextual Inspector — Image Transforms (Fit/Fill, Crop, Rotate, Flip, Opacity, Grayscale, Caption, Extract Palette) | Web | **PASS** | `screenshots/06-image-inspector-web.png` |
| Presentation Mode + Frame-by-Frame Prev/Next Navigation | Web | **PASS** | `screenshots/07-presentation-mode-web.png` |
| Autosave & Reload Persistence | Web | **PASS** | `screenshots/08-after-reload-persistence-web.png` |
| Multi-Account Sharing, Notifications & Revocation Redaction | API / Integration | **PASS** | `tests/integration/collaboration-notifications-e2e.test.ts` (1/1 PASS) |
| Visual Boards API (Nested Boards, Synced Notes, Connectors, Source Redaction, Record Progress) | API / Integration | **PASS** | `tests/integration/visual-boards-api.test.ts` (3/3 PASS) |
| Spatial Index, Viewport Culling, Smart Arrange, Normalize Width/Height, Autosave Queue | Unit | **PASS** | `tests/unit/boards-engine-upgrade.test.tsx` (6/6 PASS) |
| Live Physical NAS / Cloud OAuth / External SMTP / Packaged Mobile Device | External | **NOT VERIFIED** | Requires live external provider credentials / physical device |

## 4. Automated Test Commands Run
- `npm.cmd run build` — **PASS**
- `npx.cmd vitest run tests/unit/boards-engine-upgrade.test.tsx tests/integration/visual-boards-api.test.ts tests/integration/collaboration-notifications-e2e.test.ts` — **PASS (3/3 files, 10/10 tests)**
- `npx.cmd playwright test tests/e2e/boards-next-gen.spec.ts --reporter=list` — **PASS (1/1 live browser E2E test, 8 screenshots captured)**
