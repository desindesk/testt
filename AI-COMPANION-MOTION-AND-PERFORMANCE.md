# AI Companion — Motion & Performance
- Centralised `AI_COMPANION_MOTION` configuration: 320ms handoff, 240ms minimize/close, 280ms reopen, 250ms expand/restore, 420ms return to Home, `cubic-bezier(0.22, 1, 0.36, 1)`: **PASS**.
- Lightweight CSS transforms/opacity, zero new animation dependencies, `prefers-reduced-motion: reduce` disables transitions/animations: **PASS**.
- Live 60fps profiling & video recordings: **NOT RUN** (deferred to manual UX acceptance).
