# Quick Access and Pinned Verification
- Conditional Pinned Sidebar in `packages/ui/src/shell/NonHomeShell.tsx`: `sidebar-pin-section` renders ONLY when `quickAccessPins.length > 0`; zero heading, icon, divider, or space when empty: **PASS**.
- Right-click context menu pinning (`Pin to Quick Access` / `Unpin from Quick Access`): preserved in existing workspace context menus.
