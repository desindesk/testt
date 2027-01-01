# Permanent Rule — CWOS Universal Motion & Effects System

All existing and future CWOS modules, pages, components, dialogs, menus, actions, and interactive features must follow the centralized CWOS Motion & Effects System (`packages/ui/src/motion/`, documented in `MOTION-DESIGN-SYSTEM.md`).

- Reuse approved motion tokens (`MOTION_SCALE`, `MOTION_DURATIONS`, `MOTION_EASINGS`, `--cw-motion-*`), presets, shared components (`PageTransition`, `CollapseTransition`, `MotionItem`, `SavedIndicator`, `useRecordMotion`), and accessibility preferences (`useMotionPreference`).
- Synchronize Ant Design 6.7.4 motion tokens exclusively through `DesignSystemProvider.tsx`.
- Honour `prefers-reduced-motion`, `Reduced`, and `Off` modes automatically.
- Never show visual success/saved states before actual backend persistence succeeds, and never couple critical business logic to animation completion callbacks.
- Do not introduce isolated, inconsistent, or hardcoded animation implementations without a documented technical justification.
