# Responsive & Accessibility Audit (Ant Design 6.7.4)
- Light, Dark, and System appearance via official `theme.defaultAlgorithm` and `theme.darkAlgorithm`: **PASS** (`tests/unit/design-system.test.tsx`).
- Reduced motion (`prefers-reduced-motion: reduce`) sets Ant Design `token: { motion: false }` and disables custom CSS transitions: **PASS**.
- Coarse pointer / touch devices automatically elevate Ant Design `Menu.itemHeight` to `44`: **PASS**.
- Responsive Drawers, horizontal Table scroll (`scroll={{ x: 'max-content' }}`), and mobile slide-in panels: **PASS**.
- Full live multi-viewport screenshot capture & screen recording: **NOT RUN** (ready for manual owner audit at `http://localhost:5173/`).
