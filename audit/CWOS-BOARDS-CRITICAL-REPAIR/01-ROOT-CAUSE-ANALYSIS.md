# 01 — Root Cause Analysis (Boards Critical Repair)

1. **Overpowering Graph-Paper Grid:** `VisualBoardStudio.tsx` rendered 24px `var(--cw-border-divider)` grid lines by default. Fixed by defaulting new Boards to `'plain'` (`0041_board_plain_default_background.sql`) and making optional Grid (32px, 55% subtle border) and Dots (28px, subtle border) visually unobtrusive.
2. **Horizontal Scrollbar Below Left Toolbar:** `.cw-board-tools` had `width: 82px; overflow-y: auto;` without `overflow-x: hidden`, causing `Add record` to trigger a horizontal scrollbar on Windows. Fixed with `width: 88px; overflow-x: hidden;` and single-line ellipsis on `.cw-board-tool.ant-btn`.
3. **Checklist Card Clutter:** `VisualBoardCardRenderer.tsx` rendered permanent `Make Task` and `×` buttons on every checklist row, truncating item text. Fixed with `.cw-checklist-row-actions` revealed only on hover/focus-within.
4. **Card Sizing & Readability:** Default card widths were cramped (Note 260px, Checklist 260px, Image 280px, Section 300px). Upgraded to studio-grade defaults (Note 300×220, Sticky Note 220×180, Checklist 320px, Image 320px, File/Folder 280px, Section 340px).
5. **Zoom & Pan:** Ctrl/Cmd+Wheel zoomed without anchoring to the cursor, and Space+Drag panning was missing. Fixed pointer-centred wheel zoom and added Space+Drag panning.
6. **Connector Visual Weight:** Unselected connectors rendered with heavy stroke and full opacity. Refined to subtle `1.5px` `strokeOpacity: 0.65` at rest, highlighting cleanly on selection.
