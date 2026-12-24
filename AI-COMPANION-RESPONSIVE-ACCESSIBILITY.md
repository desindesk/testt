# AI Companion — Responsive & Accessibility
- Desktop (> 900px): docked `clamp(320px, 36vw, 600px)`, expanded `clamp(420px, 55vw, 860px)`, inline `<aside>` with no modal focus trap or background blur: **PASS**.
- Tablet (<= 900px): right-side slide-in `min(94vw, 440px)`.
- Mobile (<= 480px): full-width `100vw` slide-in with `env(safe-area-inset-bottom)` padding.
- Accessible names & tooltips on Expand/Restore, Minimize, Close, Floating Pill, and Floating Icon: **PASS**.
- Multi-viewport browser matrix & native mobile virtual keyboard: **NOT RUN**.
