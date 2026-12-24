# Adaptive Home — Responsive & Accessibility Verification Report

## Responsive Layout Rules (`packages/ui/src/tokens/tokens.css`)
- **Desktop / Laptop (> 900px)**: Layout 18 grid `minmax(220px, 1fr) 1px minmax(0, 2fr)` (~1/3 left vertical navigation, 1px neutral divider, ~2/3 right conversation workspace with bottom-anchored composer).
- **Tablet & Mobile (<= 900px)**: Stacked single-column layout (`grid-template-columns: 1fr; grid-template-rows: auto 1px 1fr`), horizontally scrollable compact navigation bar, safe-area bottom padding (`env(safe-area-inset-bottom, 0px)`), zero unintended horizontal overflow.
- **Browser viewport matrix (2560px–360px) & native mobile virtual keyboard**: **NOT RUN** (deferred to manual/Playwright responsive pass).

## Accessibility & Reduced Motion
- Inline workspace (`<main>` + `<aside>` + `<section>`), never modal, never traps keyboard focus: **PASS**
- Accessible labels on composer (`Ask or search workspace`), Send button, Close button (`aria-label="Close conversation"`), and navigation (`aria-label="Workspace destinations"`): **PASS**
- Escape closes active workspace while respecting nested `[role="dialog"]`, `[role="menu"]`, `.ant-modal`, `.ant-dropdown`, `.ant-popover`: **PASS**
- `prefers-reduced-motion: reduce` disables FLIP transforms, icon lift, send press scale, and reveal/theme transitions: **PASS**
- Intelligent Conversation Scrolling pauses auto-follow when user scrolls up (> 48px from bottom) and resumes near bottom: **PASS**
