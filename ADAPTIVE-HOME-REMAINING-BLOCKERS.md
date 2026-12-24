# Adaptive Home — Remaining Blockers Report

1. **Pre-existing TypeScript errors on `feature/antd-6-7-2-full-migration`**:
   - `packages/ui/src/contacts/ContactsWorkspace.tsx(683,196)`: TS1117 duplicate property.
   - `packages/ui/src/shell/NonHomeShell.tsx(327,218)`: TS1117 duplicate property.
   - Outside Adaptive Home scope; left untouched to avoid unrelated edits.
2. **Unintegrated Design System Variants**:
   - `shadcn/ui` and `shadcn with clr` are not present in `DesignSystemProvider.tsx` on this branch; compatibility matrix entries are marked `BLOCKED / NOT APPLICABLE`.
3. **Manual UX, Live Screenshots, Slow-Motion Recordings & Native Runtime**:
   - Live browser screenshots, slow-motion motion recordings, Electron desktop smoke, and native mobile virtual keyboard verification are `NOT RUN` in this automated pass and ready for product owner acceptance at `http://localhost:5173/`.
